/**
 * Three rate limit algorithms behind one interface (sources in research/claims/rate-limiting.tsv).
 *
 * TokenBucket follows Envoy's local_ratelimit token bucket (AtomicTokenBucketImpl, v1.36.4):
 * - the bucket starts full with max_tokens;
 * - it refills continuously at tokens_per_fill / fill_interval tokens per second, up to
 *   max_tokens (Envoy before v1.31 refilled on a timer, adding tokens_per_fill once per
 *   fill_interval; the 1.31.0 changelog moved local_ratelimit to a non-timer token bucket);
 * - a request takes 1 token, or is rejected when less than 1 is left.
 * A client that was idle can send max_tokens at once; after that it gets the refill rate.
 *
 * FixedWindow follows envoyproxy/ratelimit's requests_per_unit: windows of one unit aligned to
 * the epoch, a counter per window, and every request over the count is rejected until the next
 * window starts. Two full windows back to back let 2 x limit through around the boundary.
 *
 * SlidingWindowCounter follows Cloudflare's approximation: the previous window's count weighted
 * by how much of it is still inside the last `windowMs`, plus the current window's count. The
 * admission rule is this code's own choice, not Cloudflare's (the post doesn't state one): a
 * request passes when the estimate, the request included, stays within the limit, and only
 * requests that pass are counted.
 *
 * Time is passed in (ms), so a simulation and a test can step the limiters. Keep one limiter per
 * client key (API key, user, IP); see KeyedLimiter.
 */

export interface Decision {
  readonly allowed: boolean;
  /** When rejected: ms until a request would be allowed again (for Retry-After). */
  readonly retryAfterMs: number;
}

export interface RateLimiter {
  tryAcquire(nowMs: number): Decision;
}

export interface TokenBucketConfig {
  /** token_bucket.max_tokens: capacity and initial tokens. */
  readonly maxTokens: number;
  /** token_bucket.tokens_per_fill (Envoy default 1). */
  readonly tokensPerFill: number;
  /** token_bucket.fill_interval in ms (Envoy requires at least 50 ms). */
  readonly fillIntervalMs: number;
}

/** The Envoy field each value maps to, for labels. */
export const CONFIG_NAMES = {
  maxTokens: "max_tokens",
  tokensPerFill: "tokens_per_fill",
  fillIntervalMs: "fill_interval",
} as const satisfies Record<keyof TokenBucketConfig, string>;

export class TokenBucket implements RateLimiter {
  private level: number;
  private updatedAt: number;
  /** Tokens per ms. */
  readonly fillRate: number;

  constructor(
    readonly config: TokenBucketConfig,
    nowMs: number,
  ) {
    this.level = config.maxTokens;
    this.updatedAt = nowMs;
    this.fillRate = config.tokensPerFill / config.fillIntervalMs;
  }

  /** Tokens left at `nowMs` (Envoy's X-RateLimit-Remaining shows this rounded down). */
  tokens(nowMs: number): number {
    return Math.min(this.config.maxTokens, this.level + (nowMs - this.updatedAt) * this.fillRate);
  }

  tryAcquire(nowMs: number): Decision {
    const tokens = this.tokens(nowMs);
    this.level = tokens;
    this.updatedAt = nowMs;
    if (tokens >= 1) {
      this.level -= 1;
      return { allowed: true, retryAfterMs: 0 };
    }
    return { allowed: false, retryAfterMs: Math.ceil((1 - tokens) / this.fillRate) };
  }
}

export interface WindowConfig {
  /** Requests allowed per window (envoyproxy/ratelimit requests_per_unit). */
  readonly limit: number;
  /** Window length in ms (unit: second is 1000). */
  readonly windowMs: number;
}

export class FixedWindow implements RateLimiter {
  private windowStart = -Infinity;
  private count = 0;

  constructor(readonly config: WindowConfig) {}

  /** Requests counted in the window that holds `nowMs`. */
  used(nowMs: number): number {
    return this.startOf(nowMs) === this.windowStart ? this.count : 0;
  }

  tryAcquire(nowMs: number): Decision {
    const start = this.startOf(nowMs);
    if (start !== this.windowStart) {
      this.windowStart = start;
      this.count = 0;
    }
    if (this.count < this.config.limit) {
      this.count += 1;
      return { allowed: true, retryAfterMs: 0 };
    }
    return { allowed: false, retryAfterMs: start + this.config.windowMs - nowMs };
  }

  private startOf(nowMs: number): number {
    return Math.floor(nowMs / this.config.windowMs) * this.config.windowMs;
  }
}

export class SlidingWindowCounter implements RateLimiter {
  private windowStart = 0;
  private previous = 0;
  private current = 0;

  constructor(readonly config: WindowConfig) {}

  /** previous x (share of the previous window still inside the last windowMs) + current. */
  estimate(nowMs: number): number {
    this.roll(nowMs);
    const elapsed = (nowMs - this.windowStart) / this.config.windowMs;
    return this.previous * (1 - elapsed) + this.current;
  }

  tryAcquire(nowMs: number): Decision {
    const estimate = this.estimate(nowMs);
    if (estimate + 1 <= this.config.limit) {
      this.current += 1;
      return { allowed: true, retryAfterMs: 0 };
    }
    // The estimate falls as the older window's weight shrinks. Solve weight x older + newer + 1
    // <= limit for the time: in this window if this window still has room, else in the next.
    const { windowMs, limit } = this.config;
    const roomNow = this.current + 1 <= limit;
    const [older, newer, start] = roomNow
      ? [this.previous, this.current, this.windowStart]
      : [this.current, 0, this.windowStart + windowMs];
    const freeAt = start + windowMs * (1 - (limit - 1 - newer) / older);
    return { allowed: false, retryAfterMs: Math.max(1, Math.ceil(freeAt - nowMs)) };
  }

  private roll(nowMs: number): void {
    const { windowMs } = this.config;
    const start = Math.floor(nowMs / windowMs) * windowMs;
    if (start === this.windowStart) return;
    this.previous = start - this.windowStart === windowMs ? this.current : 0;
    this.current = 0;
    this.windowStart = start;
  }
}

/** One limiter per client key, made on first use. Evict idle keys in real code (Envoy keeps an LRU). */
export class KeyedLimiter {
  private readonly limiters = new Map<string, RateLimiter>();

  constructor(private readonly create: () => RateLimiter) {}

  tryAcquire(key: string, nowMs: number): Decision {
    let limiter = this.limiters.get(key);
    if (!limiter) {
      limiter = this.create();
      this.limiters.set(key, limiter);
    }
    return limiter.tryAcquire(nowMs);
  }
}

/**
 * The 429 a rejected request gets. Retry-After takes whole seconds (RFC 9110 delay-seconds), so
 * this rounds up.
 */
export function tooManyRequests(decision: Decision): {
  status: 429;
  headers: Record<string, string>;
} {
  return {
    status: 429,
    headers: { "retry-after": String(Math.max(1, Math.ceil(decision.retryAfterMs / 1000))) },
  };
}
