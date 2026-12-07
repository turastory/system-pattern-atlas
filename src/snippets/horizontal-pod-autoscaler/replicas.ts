/**
 * The HorizontalPodAutoscaler's replica count for a CPU utilization target, with the default
 * scaling behavior (Kubernetes v1.34.2, pkg/controller/podautoscaler). The recorded runs on this
 * page compared every scale-up the HPA made with `scaleUp`.
 */

/**
 * Utilization the HPA reports: the Pods' CPU usage over their CPU requests, truncated to a whole
 * percent. Without a request it is not defined, and the HPA does nothing for the metric.
 */
export function utilization(usageMilli: readonly number[], requestMilli: readonly number[]) {
  const requested = requestMilli.reduce((sum, n) => sum + n, 0);
  if (requestMilli.length === 0 || requestMilli.some((n) => !(n > 0)))
    throw new Error("missing request for cpu");
  return Math.floor((usageMilli.reduce((sum, n) => sum + n, 0) * 100) / requested);
}

export interface Reading {
  /** Replicas of the target now. */
  readonly currentReplicas: number;
  /** Ready Pods with a metric, the Pods the utilization came from. */
  readonly readyPods: number;
  /** Their average utilization in percent, as in the HPA status. */
  readonly utilization: number;
  /** averageUtilization in the HPA spec. */
  readonly target: number;
  /** --horizontal-pod-autoscaler-tolerance, 0.1 by default. */
  readonly tolerance?: number;
}

/**
 * desiredReplicas = ceil(readyPods * utilization / target), unless the ratio is within the
 * tolerance of 1.0. This is the case with every Pod Ready and measured; Pods that are starting
 * or have no sample yet are counted pessimistically (see replicas.go).
 */
export function recommend({
  currentReplicas,
  readyPods,
  utilization,
  target,
  tolerance = 0.1,
}: Reading) {
  const ratio = utilization / target;
  if (ratio >= 1 - tolerance && ratio <= 1 + tolerance) return currentReplicas;
  return Math.ceil(ratio * readyPods);
}

export interface Bounds {
  readonly minReplicas: number;
  readonly maxReplicas: number;
}

/**
 * A scale-up with the default behavior: no stabilization, and within one 15 s period at most
 * 100% more Pods or 4 more Pods, whichever is larger; then minReplicas and maxReplicas.
 */
export function scaleUp(reading: Reading, bounds: Bounds): number {
  const wanted = recommend(reading);
  const limit = Math.max(reading.currentReplicas * 2, reading.currentReplicas + 4);
  return Math.max(bounds.minReplicas, Math.min(bounds.maxReplicas, limit, wanted));
}

/**
 * A scale-down: the highest recommendation of the last `windowSeconds` (300 by default) wins, so
 * replicas fall only after the load has stayed low for the whole window.
 */
export function stabilizedDown(
  history: readonly { readonly atSeconds: number; readonly replicas: number }[],
  nowSeconds: number,
  windowSeconds = 300,
): number {
  const recent = history.filter((h) => h.atSeconds > nowSeconds - windowSeconds);
  if (recent.length === 0) throw new Error("no recommendation in the window");
  return Math.max(...recent.map((h) => h.replicas));
}
