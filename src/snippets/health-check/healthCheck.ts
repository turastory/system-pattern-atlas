/**
 * An active health checker for one upstream host, with the rules Envoy v1.36 applies, and a host
 * picker with Envoy's panic threshold.
 *
 * - A probe that times out or cannot connect counts toward `unhealthyThreshold` consecutive
 *   failures. A response whose status is not expected (200 by default) marks the host unhealthy
 *   at once, unless the status is listed as retriable.
 * - An unhealthy host needs `healthyThreshold` consecutive passing probes to come back. A host
 *   that has never been checked becomes healthy on its first passing probe.
 * - pickable(): Envoy normally balances only across healthy hosts. When the healthy share falls
 *   below the panic threshold (50% by default), it balances across all hosts; with a threshold
 *   of 0 it never panics and answers "503 no healthy upstream" when none is healthy.
 *
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/core/v3/health_check.proto
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/arch_overview/upstream/load_balancing/panic_threshold
 * The entry's scenes replay probes recorded against Envoy 1.36.4 through this checker
 * (research/verify/health-check).
 */

export type ProbeResult =
  | { readonly kind: "status"; readonly status: number }
  | { readonly kind: "timeout" }
  | { readonly kind: "connect-failure" };

export interface HealthCheckOptions {
  readonly unhealthyThreshold: number;
  readonly healthyThreshold: number;
  readonly expectedStatuses?: readonly number[];
  readonly retriableStatuses?: readonly number[];
}

export class ActiveHealthChecker {
  private healthy = false;
  private checked = false;
  private failures = 0;
  private successes = 0;

  constructor(readonly options: HealthCheckOptions) {
    if (options.unhealthyThreshold < 1 || options.healthyThreshold < 1)
      throw new Error("thresholds must be at least 1");
  }

  isHealthy(): boolean {
    return this.healthy;
  }

  /** Feeds one probe result; returns whether the host is healthy afterwards. */
  record(result: ProbeResult): boolean {
    const expected = this.options.expectedStatuses ?? [200];
    const passed = result.kind === "status" && expected.includes(result.status);
    if (passed) {
      this.failures = 0;
      this.successes += 1;
      if (!this.checked || this.successes >= this.options.healthyThreshold) this.healthy = true;
    } else {
      this.successes = 0;
      this.failures += 1;
      const retriable =
        result.kind !== "status" || (this.options.retriableStatuses ?? []).includes(result.status);
      if (!retriable || this.failures >= this.options.unhealthyThreshold) this.healthy = false;
    }
    this.checked = true;
    return this.healthy;
  }
}

/**
 * The hosts a load balancer may pick from: the healthy ones, or all of them when the healthy share
 * is below `panicThresholdPercent`. An empty list means every request fails with 503.
 */
export function pickable<T>(
  hosts: readonly { readonly host: T; readonly healthy: boolean }[],
  panicThresholdPercent = 50,
): T[] {
  const healthy = hosts.filter((item) => item.healthy).map((item) => item.host);
  const healthyPercent = hosts.length === 0 ? 0 : (healthy.length / hosts.length) * 100;
  if (panicThresholdPercent > 0 && healthyPercent < panicThresholdPercent)
    return hosts.map((item) => item.host);
  return healthy;
}
