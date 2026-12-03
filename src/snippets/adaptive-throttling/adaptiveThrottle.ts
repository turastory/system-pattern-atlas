/**
 * Client-side adaptive throttling from the Google SRE book, chapter 21 "Handling Overload"
 * (sources in research/claims/adaptive-throttling.tsv).
 *
 * Each client counts, over a sliding window (two minutes in the book):
 *   requests: requests the application attempted, including those this throttle rejected
 *   accepts : requests the backend accepted
 * and rejects a new request locally, before it reaches the network, with probability
 *   max(0, (requests - K * accepts) / (requests + 1))
 * K = 2 lets about twice as many requests reach the backend as it accepts; a smaller K rejects
 * more at the client and leaves the backend fewer requests to turn away.
 *
 * The window is a ring of buckets, so old counts fall out bucket by bucket. Time and the random
 * number are passed in, so a simulation and a test can replay a run.
 */

export interface ThrottleConfig {
  /** The accepts multiplier K. The book prefers 2. */
  readonly k: number;
  /** Length of the sliding window. */
  readonly windowMs: number;
  /** Length of one bucket; windowMs must be a multiple of it. */
  readonly bucketMs: number;
}

export const SRE_BOOK: ThrottleConfig = { k: 2, windowMs: 120_000, bucketMs: 1_000 };

interface Bucket {
  start: number;
  requests: number;
  accepts: number;
}

/** max(0, (requests - k * accepts) / (requests + 1)). */
export function rejectProbability(requests: number, accepts: number, k: number): number {
  return Math.max(0, (requests - k * accepts) / (requests + 1));
}

export class AdaptiveThrottle {
  private readonly buckets: Bucket[];

  constructor(readonly config: ThrottleConfig) {
    const count = Math.round(config.windowMs / config.bucketMs);
    this.buckets = Array.from({ length: count }, () => ({
      start: -Infinity,
      requests: 0,
      accepts: 0,
    }));
  }

  private bucket(nowMs: number): Bucket {
    const { bucketMs } = this.config;
    const start = Math.floor(nowMs / bucketMs) * bucketMs;
    const slot = this.buckets[Math.floor(nowMs / bucketMs) % this.buckets.length]!;
    if (slot.start !== start) {
      slot.start = start;
      slot.requests = 0;
      slot.accepts = 0;
    }
    return slot;
  }

  /** requests and accepts inside the window that ends at `nowMs`. */
  counts(nowMs: number): { requests: number; accepts: number } {
    const oldest = nowMs - this.config.windowMs;
    let requests = 0;
    let accepts = 0;
    for (const b of this.buckets) {
      if (b.start <= oldest) continue;
      requests += b.requests;
      accepts += b.accepts;
    }
    return { requests, accepts };
  }

  probability(nowMs: number): number {
    const { requests, accepts } = this.counts(nowMs);
    return rejectProbability(requests, accepts, this.config.k);
  }

  /**
   * Counts the attempt and decides: true to send it, false to fail it locally.
   * `random` is a number in [0, 1), e.g. Math.random().
   */
  allow(nowMs: number, random: number): boolean {
    const p = this.probability(nowMs);
    this.bucket(nowMs).requests += 1;
    return random >= p;
  }

  /** The backend accepted a request sent at or before `nowMs`. */
  accepted(nowMs: number): void {
    this.bucket(nowMs).accepts += 1;
  }
}
