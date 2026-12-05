/**
 * Two ways to decide that a host should stop getting traffic, with Envoy's parameter names.
 *
 * - ActiveHealthCheck: probe results in a row. A host leaves after `unhealthyThreshold` failed
 *   probes and returns after `healthyThreshold` good ones. It only sees what the probe path
 *   exercises: a host whose /healthz still answers 200 stays in.
 * - OutlierDetector: real responses. After `consecutive5xx` server errors in a row a host is
 *   ejected for `baseEjectionTimeMs` times the number of times it has been ejected, as long as
 *   the share of hosts out, this one included, stays within `maxEjectionPercent`.
 */

export class ActiveHealthCheck {
  private failures = 0;
  private successes = 0;
  healthy = true;

  constructor(
    private readonly unhealthyThreshold = 3,
    private readonly healthyThreshold = 2,
  ) {}

  record(ok: boolean): void {
    if (ok) {
      this.failures = 0;
      this.successes += 1;
      if (!this.healthy && this.successes >= this.healthyThreshold) this.healthy = true;
    } else {
      this.successes = 0;
      this.failures += 1;
      if (this.healthy && this.failures >= this.unhealthyThreshold) this.healthy = false;
    }
  }
}

export interface OutlierConfig {
  readonly consecutive5xx: number;
  readonly baseEjectionTimeMs: number;
  readonly maxEjectionPercent: number;
}

/** Envoy's defaults: 5 in a row, 30 s, at most 10% of the hosts. */
export const ENVOY_DEFAULTS: OutlierConfig = {
  consecutive5xx: 5,
  baseEjectionTimeMs: 30_000,
  maxEjectionPercent: 10,
};

interface HostState {
  consecutive: number;
  ejections: number;
  ejectedUntil: number;
}

export class OutlierDetector {
  private readonly hosts = new Map<string, HostState>();

  constructor(
    hosts: readonly string[],
    private readonly config: OutlierConfig = ENVOY_DEFAULTS,
  ) {
    for (const host of hosts)
      this.hosts.set(host, { consecutive: 0, ejections: 0, ejectedUntil: 0 });
  }

  isEjected(host: string, now: number): boolean {
    return (this.hosts.get(host)?.ejectedUntil ?? 0) > now;
  }

  /** Records one response; returns true when this response ejects the host. */
  record(host: string, status: number, now: number): boolean {
    const state = this.hosts.get(host);
    if (!state) return false;
    if (status < 500) {
      state.consecutive = 0;
      return false;
    }
    state.consecutive += 1;
    if (state.consecutive < this.config.consecutive5xx || this.isEjected(host, now)) return false;
    const out = [...this.hosts.keys()].filter((name) => this.isEjected(name, now)).length;
    // Envoy checks the share out after this ejection: with 3 hosts and the default 10%, none.
    if (((out + 1) / this.hosts.size) * 100 > this.config.maxEjectionPercent) return false;
    state.ejections += 1;
    state.consecutive = 0;
    state.ejectedUntil = now + this.config.baseEjectionTimeMs * state.ejections;
    return true;
  }
}
