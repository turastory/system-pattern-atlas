/**
 * Outlier detection for one upstream cluster, with the rules Envoy v1.36 applies.
 *
 * - Every response is counted per host. A 5xx raises the host's consecutive 5xx counter, anything
 *   else resets it. At `consecutive5xx` errors in a row the host is ejected at once.
 * - Ejection is allowed only while (ejected hosts + 1) / hosts, in percent, stays at or below
 *   `maxEjectionPercent`. Envoy's default of 10 ejects nobody in a cluster of fewer than 10 hosts.
 * - An ejected host stays out for `baseEjectionTimeMs` times its ejection count, capped at
 *   `maxEjectionTimeMs`. Envoy checks this only on its interval sweep, so the time rounds up.
 *   A host that stays in for a whole interval after it came back lowers the count by one.
 * - On each sweep, failure percentage ejection (when enforced) ejects every host whose failed
 *   share of requests in the last interval is at least `failurePercentageThreshold`, if it had at
 *   least `failurePercentageRequestVolume` requests and at least `failurePercentageMinimumHosts`
 *   hosts had that many.
 * - With active health checking, a passing check unejects the host at once unless
 *   `successfulActiveHealthCheckUnejectHost` is false.
 *
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/arch_overview/upstream/outlier
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/cluster/v3/outlier_detection.proto
 * https://github.com/envoyproxy/envoy/blob/v1.36.4/source/common/upstream/outlier_detection_impl.cc
 * The entry's tests feed seven of the eight recorded Envoy 1.36.4 runs
 * (research/verify/outlier-detection) through this detector. The run where health checks
 * uneject the host is left out because the log lacks the health check times. The log also lacks
 * the phase of Envoy's sweep timer, so the tests fit it per run to Envoy's own ejection times;
 * the timing match is fitted, not an independent check.
 */

export interface OutlierOptions {
  readonly consecutive5xx?: number;
  readonly intervalMs?: number;
  readonly baseEjectionTimeMs?: number;
  readonly maxEjectionTimeMs?: number;
  readonly maxEjectionPercent?: number;
  readonly failurePercentageThreshold?: number;
  /** Envoy's enforcing_failure_percentage, 0 or 100 here: 0 (the default) turns it off. */
  readonly enforcingFailurePercentage?: number;
  readonly failurePercentageRequestVolume?: number;
  readonly failurePercentageMinimumHosts?: number;
  readonly successfulActiveHealthCheckUnejectHost?: boolean;
}

/** Envoy's defaults (outlier_detection.proto). */
export const ENVOY_DEFAULTS = {
  consecutive5xx: 5,
  intervalMs: 10_000,
  baseEjectionTimeMs: 30_000,
  maxEjectionTimeMs: 300_000,
  maxEjectionPercent: 10,
  failurePercentageThreshold: 85,
  enforcingFailurePercentage: 0,
  failurePercentageRequestVolume: 50,
  failurePercentageMinimumHosts: 5,
  successfulActiveHealthCheckUnejectHost: true,
} as const satisfies Required<OutlierOptions>;

export interface OutlierEvent {
  readonly at: number;
  readonly host: string;
  readonly ejected: boolean;
  readonly reason: "consecutive-5xx" | "failure-percentage" | "time" | "health-check";
}

interface HostState {
  consecutive: number;
  ejected: boolean;
  ejections: number;
  backoff: number;
  ejectedAt: number;
  unejectedAt: number | null;
  total: number;
  failed: number;
}

export class OutlierDetector {
  readonly options: Required<OutlierOptions>;
  readonly events: OutlierEvent[] = [];
  private readonly state = new Map<string, HostState>();

  constructor(hosts: readonly string[], options: OutlierOptions = {}) {
    this.options = { ...ENVOY_DEFAULTS, ...options };
    for (const host of hosts)
      this.state.set(host, {
        consecutive: 0,
        ejected: false,
        ejections: 0,
        backoff: 0,
        ejectedAt: 0,
        unejectedAt: null,
        total: 0,
        failed: 0,
      });
  }

  isEjected(host: string): boolean {
    return this.host(host).ejected;
  }

  /** Hosts a load balancer may pick: every host that is not ejected. */
  available(): string[] {
    return [...this.state].filter(([, s]) => !s.ejected).map(([host]) => host);
  }

  /** Counts one response from `host` at `atMs`; a 5xx in a row may eject the host. */
  record(host: string, status: number, atMs: number): void {
    const s = this.host(host);
    s.total += 1;
    if (status < 500 || status > 599) {
      s.consecutive = 0;
      return;
    }
    s.failed += 1;
    s.consecutive += 1;
    if (s.consecutive === this.options.consecutive5xx) {
      if (!s.ejected) this.eject(host, atMs, "consecutive-5xx");
      s.consecutive = 0;
    }
  }

  /** The interval sweep: uneject hosts whose time is up, then run failure percentage. */
  sweep(atMs: number): void {
    const o = this.options;
    for (const [host, s] of this.state) {
      const out = Math.min(o.baseEjectionTimeMs * s.backoff, o.maxEjectionTimeMs);
      if (s.ejected && atMs - s.ejectedAt >= out) this.uneject(host, atMs, "time");
    }
    const counted = [...this.state].filter(([, s]) => s.total >= o.failurePercentageRequestVolume);
    if (o.enforcingFailurePercentage > 0 && counted.length >= o.failurePercentageMinimumHosts)
      for (const [host, s] of counted)
        if (!s.ejected && (s.failed / s.total) * 100 >= o.failurePercentageThreshold)
          this.eject(host, atMs, "failure-percentage");
    for (const s of this.state.values()) {
      s.total = 0;
      s.failed = 0;
      if (!s.ejected && s.unejectedAt !== null && atMs - s.unejectedAt >= o.intervalMs)
        s.backoff = Math.max(0, s.backoff - 1);
    }
  }

  /** A passing active health check of `host`. */
  healthCheckPassed(host: string, atMs: number): void {
    if (this.options.successfulActiveHealthCheckUnejectHost && this.host(host).ejected)
      this.uneject(host, atMs, "health-check");
  }

  private eject(host: string, atMs: number, reason: OutlierEvent["reason"]): void {
    const o = this.options;
    const ejected = [...this.state.values()].filter((s) => s.ejected).length;
    if ((100 * (ejected + 1)) / this.state.size > o.maxEjectionPercent) return;
    const s = this.host(host);
    s.ejected = true;
    s.ejections += 1;
    s.ejectedAt = atMs;
    if (s.backoff * o.baseEjectionTimeMs < o.maxEjectionTimeMs + o.baseEjectionTimeMs)
      s.backoff += 1;
    this.events.push({ at: atMs, host, ejected: true, reason });
  }

  private uneject(host: string, atMs: number, reason: OutlierEvent["reason"]): void {
    const s = this.host(host);
    s.ejected = false;
    s.consecutive = 0;
    s.unejectedAt = atMs;
    this.events.push({ at: atMs, host, ejected: false, reason });
  }

  private host(host: string): HostState {
    const s = this.state.get(host);
    if (!s) throw new Error(`unknown host ${host}`);
    return s;
  }
}
