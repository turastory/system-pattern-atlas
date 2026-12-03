/**
 * A token bucket with the two answers to an empty bucket (sources in research/claims/token-bucket.tsv).
 *
 * - The bucket holds at most `burstLimit` tokens and starts full. Tokens come back at `rateLimit`
 *   per second (AWS API Gateway: "the rate, in requests per second, that tokens are added to the
 *   token bucket" and "the capacity of the token bucket"; golang.org/x/time/rate: "a token bucket
 *   of size b, initially full and refilled at rate r tokens per second").
 * - Refill is computed from the elapsed time whenever the bucket is read, so nothing runs on a
 *   timer. With `fillIntervalMs` set, the bucket instead gets `rateLimit x fillIntervalMs` tokens
 *   at once at the end of each interval, the way Envoy local_ratelimit filled its bucket on a timer
 *   before v1.31.
 * - `tryTake` answers at once: a request takes a token, or is rejected when less than one is left
 *   (Allow in x/time/rate, a 429 in API Gateway and Envoy).
 * - `reserve` makes the caller wait instead: it takes the token now, lets the level go below zero,
 *   and returns how long to wait until the level is back at zero (Reserve and Wait in x/time/rate).
 *   With `maxWaitMs`, a request that would wait longer is turned away and takes nothing, like Wait
 *   when "the expected wait time exceeds the Context's Deadline".
 *
 * Time is passed in (ms), so a simulation and a test can step the bucket. Keep one bucket per
 * client key, and one shared store (Redis, as Stripe does) when several instances count together.
 */

export interface TokenBucketConfig {
  /** Tokens added per second (API Gateway rateLimit, x/time/rate r). */
  readonly rateLimit: number;
  /** Capacity and initial tokens (API Gateway burstLimit, x/time/rate b). */
  readonly burstLimit: number;
  /** Fill on a timer: rateLimit x fillIntervalMs / 1000 tokens at each interval end. */
  readonly fillIntervalMs?: number;
}

export interface Decision {
  readonly allowed: boolean;
  /** When rejected: ms until one token is back (for Retry-After). */
  readonly retryAfterMs: number;
}

export interface Reservation {
  readonly ok: boolean;
  /** How long the caller waits before going ahead; 0 when a token was there. */
  readonly waitMs: number;
}

/** The level `config` reaches at `toMs` from `level` at `fromMs`, before any request takes from it. */
export function refill(
  config: TokenBucketConfig,
  level: number,
  fromMs: number,
  toMs: number,
): number {
  const { rateLimit, burstLimit, fillIntervalMs } = config;
  if (fillIntervalMs === undefined) {
    return Math.min(burstLimit, level + ((toMs - fromMs) * rateLimit) / 1000);
  }
  const fills = Math.floor(toMs / fillIntervalMs) - Math.floor(fromMs / fillIntervalMs);
  return Math.min(burstLimit, level + (fills * rateLimit * fillIntervalMs) / 1000);
}

export class TokenBucket {
  private level: number;
  private updatedAt: number;

  constructor(
    readonly config: TokenBucketConfig,
    nowMs: number,
  ) {
    this.level = config.burstLimit;
    this.updatedAt = nowMs;
  }

  /** Tokens at `nowMs`; below zero while reservations are still waiting. */
  tokens(nowMs: number): number {
    return refill(this.config, this.level, this.updatedAt, nowMs);
  }

  tryTake(nowMs: number): Decision {
    this.advance(nowMs);
    if (this.level >= 1) {
      this.level -= 1;
      return { allowed: true, retryAfterMs: 0 };
    }
    return { allowed: false, retryAfterMs: this.untilLevel(1 - this.level, nowMs) };
  }

  reserve(nowMs: number, maxWaitMs = Infinity): Reservation {
    this.advance(nowMs);
    const waitMs = this.level >= 1 ? 0 : this.untilLevel(1 - this.level, nowMs);
    if (waitMs > maxWaitMs) return { ok: false, waitMs };
    this.level -= 1;
    return { ok: true, waitMs };
  }

  private advance(nowMs: number): void {
    this.level = this.tokens(nowMs);
    this.updatedAt = nowMs;
  }

  /** Ms from `nowMs` until `missing` more tokens have come in. */
  private untilLevel(missing: number, nowMs: number): number {
    const { rateLimit, fillIntervalMs } = this.config;
    if (fillIntervalMs === undefined) return Math.ceil((missing * 1000) / rateLimit);
    const perFill = (rateLimit * fillIntervalMs) / 1000;
    const fills = Math.ceil(missing / perFill);
    return (Math.floor(nowMs / fillIntervalMs) + fills) * fillIntervalMs - nowMs;
  }
}
