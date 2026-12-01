/**
 * Three caller-side guards against a cascade, with Envoy's rules (sources in
 * research/claims/cascading-failure.tsv; Envoy v1.36.4):
 *
 * - HealthChecker: active health checking. A host is marked unhealthy after
 *   `unhealthy_threshold` failed checks in a row and healthy again after `healthy_threshold`
 *   passing checks in a row. A check fails when the host does not answer within `timeout`.
 * - routableHosts: the healthy panic threshold. The load balancer normally uses only healthy
 *   hosts. When the healthy share drops below `healthy_panic_threshold` percent, it ignores
 *   health and balances over all hosts, so a few failed checks cannot pile the whole load onto
 *   the last healthy hosts. 0 turns panic mode off.
 * - RequestLimit: the `max_requests` circuit breaker. At most that many requests to the cluster
 *   are in flight; one more fails at once instead of holding a caller's thread.
 *
 * Time is not read here; the caller decides when to check and passes the result.
 */

export interface HealthCheckConfig {
  /** `timeout`: how long a check waits for an answer. */
  readonly timeoutMs: number;
  /** `interval`: time between checks. */
  readonly intervalMs: number;
  /** `unhealthy_threshold`: failed checks in a row that mark a host unhealthy. */
  readonly unhealthyThreshold: number;
  /** `healthy_threshold`: passing checks in a row that mark it healthy again. */
  readonly healthyThreshold: number;
}

/** The Envoy field each value maps to, for labels. */
export const HEALTH_CHECK_NAMES = {
  timeoutMs: "timeout",
  intervalMs: "interval",
  unhealthyThreshold: "unhealthy_threshold",
  healthyThreshold: "healthy_threshold",
} as const satisfies Record<keyof HealthCheckConfig, string>;

/**
 * Health of one host as the load balancer sees it. This example starts every host healthy; Envoy
 * itself can hold new hosts back until their first check (`ignore_new_hosts_until_first_hc`).
 */
export class HealthChecker {
  healthy = true;
  private failuresInRow = 0;
  private passesInRow = 0;

  constructor(private readonly config: HealthCheckConfig) {}

  /** Records one check. `answeredMs` is null when the host did not answer at all. */
  record(answeredMs: number | null): void {
    const passed = answeredMs !== null && answeredMs <= this.config.timeoutMs;
    if (passed) {
      this.failuresInRow = 0;
      this.passesInRow += 1;
      if (!this.healthy && this.passesInRow >= this.config.healthyThreshold) this.healthy = true;
      return;
    }
    this.passesInRow = 0;
    this.failuresInRow += 1;
    if (this.healthy && this.failuresInRow >= this.config.unhealthyThreshold) this.healthy = false;
  }
}

/**
 * Indexes of the hosts the load balancer may pick. Healthy hosts only, unless the healthy share
 * is below `healthyPanicThreshold` percent: then every host (panic mode).
 */
export function routableHosts(
  healthy: readonly boolean[],
  healthyPanicThreshold: number,
): number[] {
  const all = healthy.map((_, index) => index);
  const up = all.filter((index) => healthy[index]);
  const healthyPercent = healthy.length === 0 ? 0 : (100 * up.length) / healthy.length;
  return healthyPercent < healthyPanicThreshold ? all : up;
}

/** The `max_requests` circuit breaker for one cluster. */
export class RequestLimit {
  active = 0;

  constructor(readonly maxRequests: number) {}

  /** Takes a slot, or returns false when `maxRequests` are already in flight. */
  tryAcquire(): boolean {
    if (this.active >= this.maxRequests) return false;
    this.active += 1;
    return true;
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
  }
}
