/**
 * Two ways for a monitor to decide that a peer which sends heartbeats has crashed.
 *
 * - TimeoutDetector: suspect the peer once no heartbeat arrived for `timeoutMs`. Detection takes
 *   `timeoutMs` after the last heartbeat; any gap longer than that while the peer lives is a
 *   wrong suspicion.
 * - PhiAccrualDetector: the φ accrual failure detector (Hayashibara et al., 2004). It keeps the
 *   last `windowSize` inter-arrival times, fits a normal distribution to them and outputs
 *   φ = -log10(P_later(t_now - T_last)), the chance that a heartbeat comes even later than now.
 *   Suspect when φ >= `threshold`. φ = 1 means about a 10% chance the suspicion is a mistake,
 *   φ = 2 about 1%, φ = 3 about 0.1%. `minStdDeviationMs` keeps a very regular network from making
 *   the tolerance almost zero (Akka's min-std-deviation does the same).
 *   https://dspace.jaist.ac.jp/dspace/bitstream/10119/4784/1/IS-RR-2004-010.pdf
 *
 * Neither can tell a crashed peer from a paused or very slow one: both only see heartbeats stop.
 * research/verify/heartbeat records the heartbeat traces these detectors are replayed on.
 */

export interface FailureDetector {
  /** A heartbeat arrived at `atMs`. */
  heartbeat(atMs: number): void;
  /** Whether the peer is still trusted at `nowMs`. True before the first heartbeat. */
  isAvailable(nowMs: number): boolean;
}

export class TimeoutDetector implements FailureDetector {
  private last: number | null = null;

  constructor(readonly timeoutMs: number) {
    if (timeoutMs <= 0) throw new Error("timeoutMs must be positive");
  }

  heartbeat(atMs: number): void {
    this.last = atMs;
  }

  isAvailable(nowMs: number): boolean {
    return this.last === null || nowMs - this.last <= this.timeoutMs;
  }
}

export interface PhiOptions {
  /** Suspect once φ reaches this. Akka and Cassandra default to 8. */
  readonly threshold: number;
  /** How many recent inter-arrival times the distribution is fitted to. */
  readonly windowSize: number;
  /** Lower bound of the standard deviation used, in ms. */
  readonly minStdDeviationMs: number;
}

export class PhiAccrualDetector implements FailureDetector {
  private last: number | null = null;
  private readonly intervals: number[] = [];

  constructor(readonly options: PhiOptions) {
    if (options.windowSize < 1) throw new Error("windowSize must be at least 1");
  }

  heartbeat(atMs: number): void {
    if (this.last !== null) {
      this.intervals.push(atMs - this.last);
      if (this.intervals.length > this.options.windowSize) this.intervals.shift();
    }
    this.last = atMs;
  }

  /** The suspicion level at `nowMs`; 0 until two heartbeats gave one interval. */
  phi(nowMs: number): number {
    if (this.last === null || this.intervals.length === 0) return 0;
    const { mean, std } = this.stats();
    return phiOf(nowMs - this.last, mean, Math.max(std, this.options.minStdDeviationMs));
  }

  isAvailable(nowMs: number): boolean {
    return this.phi(nowMs) < this.options.threshold;
  }

  /** Mean and standard deviation of the inter-arrival times in the window. */
  stats(): { mean: number; std: number } {
    const n = this.intervals.length;
    const mean = this.intervals.reduce((sum, value) => sum + value, 0) / n;
    const variance = this.intervals.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n;
    return { mean, std: Math.sqrt(variance) };
  }
}

/** φ for `elapsedMs` since the last heartbeat under a normal distribution (mean, std). */
export function phiOf(elapsedMs: number, mean: number, std: number): number {
  const later = 0.5 * erfc((elapsedMs - mean) / (std * Math.SQRT2));
  return -Math.log10(Math.max(later, Number.MIN_VALUE));
}

/** Complementary error function (Numerical Recipes erfcc, relative error below 1.2e-7). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}

/**
 * Replays recorded heartbeat arrivals (ms, ascending) through a detector. Returns how many gaps
 * the detector suspected while heartbeats kept coming (each a wrong suspicion if the sender was
 * alive), and the first ms after the last arrival at which it suspects, searched in 1 ms steps.
 */
export function replay(
  arrivals: readonly number[],
  detector: FailureDetector,
  maxWaitMs = 10_000,
): { readonly suspicions: number; readonly suspectedAt: number | null } {
  let suspicions = 0;
  arrivals.forEach((at, index) => {
    if (index > 0 && !detector.isAvailable(at)) suspicions += 1;
    detector.heartbeat(at);
  });
  const last = arrivals.at(-1);
  if (last === undefined) return { suspicions, suspectedAt: null };
  for (let wait = 0; wait <= maxWaitMs; wait += 1)
    if (!detector.isAvailable(last + wait)) return { suspicions, suspectedAt: last + wait };
  return { suspicions, suspectedAt: null };
}
