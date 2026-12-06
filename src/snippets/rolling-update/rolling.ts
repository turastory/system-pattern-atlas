/**
 * The limits a Kubernetes Deployment keeps during a RollingUpdate, from its maxSurge and
 * maxUnavailable (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/):
 * - Both take an absolute number or a percentage of replicas. maxSurge rounds up,
 *   maxUnavailable rounds down, both default to 25%, and they cannot both be set to 0. When
 *   rounding makes both 0, the controller uses maxUnavailable 1 (ResolveFenceposts in
 *   kubernetes/kubernetes pkg/controller/deployment/util/deployment_util.go).
 * - At most replicas + maxSurge Pods exist, and at least replicas - maxUnavailable are available.
 * The recorded rolling-update runs checked every rollout they watched against `rolloutBounds`.
 */
export type IntOrPercent = number | `${number}%`;

export interface RollingUpdate {
  readonly maxSurge?: IntOrPercent;
  readonly maxUnavailable?: IntOrPercent;
}

export interface Bounds {
  readonly surge: number;
  readonly unavailable: number;
  /** Most Pods, old and new, at any moment. */
  readonly maxPods: number;
  /** Fewest available Pods at any moment. */
  readonly minAvailable: number;
}

function resolve(value: IntOrPercent, replicas: number, round: (n: number) => number): number {
  if (typeof value === "number") return value;
  return round((Number(value.slice(0, -1)) * replicas) / 100);
}

export function rolloutBounds(replicas: number, strategy: RollingUpdate = {}): Bounds {
  if (strategy.maxSurge === 0 && strategy.maxUnavailable === 0)
    throw new Error("maxSurge and maxUnavailable cannot both be 0");
  const surge = resolve(strategy.maxSurge ?? "25%", replicas, Math.ceil);
  const resolved = resolve(strategy.maxUnavailable ?? "25%", replicas, Math.floor);
  const unavailable = surge === 0 && resolved === 0 ? 1 : resolved;
  return {
    surge,
    unavailable,
    maxPods: replicas + surge,
    minAvailable: replicas - unavailable,
  };
}

/**
 * The rounds of a rollout when every new Pod becomes ready in the same time: each round adds as
 * many new Pods as the bounds allow and removes as many old ones. Returns the old and new counts
 * after each round. A real rollout overlaps rounds, so this is the order, not the timing.
 */
export function rolloutRounds(
  replicas: number,
  strategy: RollingUpdate = {},
): readonly { readonly old: number; readonly new: number }[] {
  const { maxPods, minAvailable } = rolloutBounds(replicas, strategy);
  let old = replicas;
  let fresh = 0;
  const rounds: { old: number; new: number }[] = [];
  while (old > 0 || fresh < replicas) {
    // Old Pods that can go now: available Pods may not drop below minAvailable.
    const stop = Math.min(old, Math.max(0, old + fresh - minAvailable));
    old -= stop;
    // New Pods that can start now: total Pods may not exceed maxPods.
    const start = Math.min(replicas - fresh, Math.max(0, maxPods - old - fresh));
    fresh += start;
    rounds.push({ old, new: fresh });
  }
  return rounds;
}
