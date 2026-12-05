/**
 * A failover monitor for an active-passive pair: probe the active server on a timer, declare it
 * failed after `failureThreshold` misses in a row, then promote the standby once and switch the
 * write target to it.
 *
 * PostgreSQL does not detect a failed primary or notify the standby itself; a tool around it
 * (Patroni, pg_auto_failover, this file) does that and then calls pg_promote() on the standby.
 * https://www.postgresql.org/docs/17/warm-standby-failover.html
 *
 * Detection takes between (failureThreshold - 1) and failureThreshold probe intervals after the
 * last good probe, plus the probe timeout. A shorter interval or threshold fails over sooner and
 * also fails over on a slow but living primary, which then needs fencing (see split-brain).
 *
 * research/verify/active-passive/run.mjs runs this file against postgres:17.
 */

export interface MonitorOptions {
  /** Time between probes of the active server. */
  readonly intervalMs: number;
  /** Misses in a row that count as a failure. */
  readonly failureThreshold: number;
}

export type Health = "healthy" | "suspect" | "failed";

/** Counts consecutive probe misses. Once failed it stays failed: failover happens once. */
export class HeartbeatDetector {
  private readonly threshold: number;
  private misses = 0;
  private failed = false;

  constructor(failureThreshold: number) {
    if (failureThreshold < 1) throw new Error("failureThreshold must be at least 1");
    this.threshold = failureThreshold;
  }

  record(ok: boolean): Health {
    if (this.failed) return "failed";
    this.misses = ok ? 0 : this.misses + 1;
    if (this.misses >= this.threshold) this.failed = true;
    return this.failed ? "failed" : this.misses > 0 ? "suspect" : "healthy";
  }

  get consecutiveMisses(): number {
    return this.misses;
  }
}

export interface FailoverEvent {
  readonly kind: "probe-ok" | "probe-miss" | "detected" | "promoted";
  readonly at: number;
}

export interface FailoverDeps {
  /** Resolves when the active server answers (for example SELECT 1); rejects otherwise. */
  readonly probe: () => Promise<void>;
  /** Makes the standby writable (for example SELECT pg_promote()). Called once. */
  readonly promote: () => Promise<void>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
  readonly onEvent?: (event: FailoverEvent) => void;
}

export interface FailoverResult {
  readonly detectedAt: number;
  readonly promotedAt: number;
}

/** Probes until the active server fails, promotes the standby and returns when it is writable. */
export async function watchAndFailover(
  options: MonitorOptions,
  deps: FailoverDeps,
): Promise<FailoverResult> {
  const detector = new HeartbeatDetector(options.failureThreshold);
  for (;;) {
    const ok = await deps.probe().then(
      () => true,
      () => false,
    );
    deps.onEvent?.({ kind: ok ? "probe-ok" : "probe-miss", at: deps.now() });
    if (detector.record(ok) === "failed") break;
    await deps.sleep(options.intervalMs);
  }
  const detectedAt = deps.now();
  deps.onEvent?.({ kind: "detected", at: detectedAt });
  await deps.promote();
  const promotedAt = deps.now();
  deps.onEvent?.({ kind: "promoted", at: promotedAt });
  return { detectedAt, promotedAt };
}

/** The write target clients use: the active server until failover, then the promoted standby. */
export class WriteTarget<T> {
  private current: T;
  private readonly standby: T;

  constructor(active: T, standby: T) {
    this.current = active;
    this.standby = standby;
  }

  get(): T {
    return this.current;
  }

  switchToStandby(): void {
    this.current = this.standby;
  }
}
