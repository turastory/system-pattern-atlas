/**
 * Four ways to count `limit` requests per `windowMs` for one client key
 * (sources in research/claims/sliding-window.tsv).
 *
 * - FixedWindow: one counter per window aligned to the clock, reset when the next window starts
 *   (the Redis INCR rate limiter pattern). Two full windows back to back let 2 x limit through
 *   around the boundary.
 * - SlidingWindowLog: a timestamp per request; a request passes while fewer than `limit`
 *   timestamps lie in the last `windowMs`. Exact, but memory grows with the limit.
 * - SlidingWindowCounter: Cloudflare's approximation, two numbers per key. The previous window's
 *   count weighted by how much of it is still inside the last `windowMs`, plus the current
 *   window's count. It assumes the previous window's requests came evenly.
 * - SubWindowCounter: Figma's variant, fixed counters `subWindows` times smaller than the window,
 *   summed over every sub-window that overlaps the last `windowMs`. Counting the partly expired
 *   oldest one makes it a little stricter than the log, never more lenient.
 *
 * Admission is this code's choice: a request passes when the count, the request included, stays
 * within the limit, and only requests that pass are counted (Figma's log also kept counting
 * requests after a user went over, which extends the block). Time is passed in (ms) so tests and
 * the simulation can step the limiters. Keep one limiter per client key.
 */

export interface WindowConfig {
  /** Requests allowed in any window of `windowMs`. */
  readonly limit: number;
  readonly windowMs: number;
}

export interface Decision {
  readonly allowed: boolean;
  /** When rejected: ms until a request would pass, if no other request arrives (for Retry-After). */
  readonly retryAfterMs: number;
}

export interface RateLimiter {
  tryAcquire(nowMs: number): Decision;
  /** The number the limiter compares with `limit` at `nowMs`, before a new request. */
  count(nowMs: number): number;
}

const allow: Decision = { allowed: true, retryAfterMs: 0 };
const reject = (ms: number): Decision => ({
  allowed: false,
  retryAfterMs: Math.max(1, Math.ceil(ms)),
});

export class FixedWindow implements RateLimiter {
  private windowStart = -Infinity;
  private current = 0;

  constructor(readonly config: WindowConfig) {}

  count(nowMs: number): number {
    return this.startOf(nowMs) === this.windowStart ? this.current : 0;
  }

  tryAcquire(nowMs: number): Decision {
    const start = this.startOf(nowMs);
    if (start !== this.windowStart) {
      this.windowStart = start;
      this.current = 0;
    }
    if (this.current + 1 > this.config.limit) return reject(start + this.config.windowMs - nowMs);
    this.current += 1;
    return allow;
  }

  private startOf(nowMs: number): number {
    return Math.floor(nowMs / this.config.windowMs) * this.config.windowMs;
  }
}

export class SlidingWindowLog implements RateLimiter {
  /** Timestamps of passed requests, oldest first. In Redis: a sorted set scored by time. */
  readonly log: number[] = [];

  constructor(readonly config: WindowConfig) {}

  count(nowMs: number): number {
    this.evict(nowMs);
    return this.log.length;
  }

  tryAcquire(nowMs: number): Decision {
    if (this.count(nowMs) + 1 > this.config.limit) {
      // Room opens when the entry that has to leave falls out of the window.
      const leaving = this.log[this.log.length - this.config.limit] ?? nowMs;
      return reject(leaving + this.config.windowMs - nowMs);
    }
    this.log.push(nowMs);
    return allow;
  }

  /** Drops timestamps at or before nowMs - windowMs (ZREMRANGEBYSCORE in Redis). */
  private evict(nowMs: number): void {
    const edge = nowMs - this.config.windowMs;
    while ((this.log[0] ?? Infinity) <= edge) this.log.shift();
  }
}

export class SlidingWindowCounter implements RateLimiter {
  private windowStart = 0;
  private previous = 0;
  private current = 0;

  constructor(readonly config: WindowConfig) {}

  /** previous x (share of the previous window still inside the last windowMs) + current. */
  count(nowMs: number): number {
    this.roll(nowMs);
    return this.previous * this.weight(nowMs) + this.current;
  }

  /** Share of the previous window still inside the last windowMs. */
  weight(nowMs: number): number {
    return (
      1 -
      (nowMs - Math.floor(nowMs / this.config.windowMs) * this.config.windowMs) /
        this.config.windowMs
    );
  }

  /** The two numbers this limiter keeps. */
  counts(nowMs: number): { previous: number; current: number } {
    this.roll(nowMs);
    return { previous: this.previous, current: this.current };
  }

  tryAcquire(nowMs: number): Decision {
    const { limit, windowMs } = this.config;
    if (this.count(nowMs) + 1 <= limit) {
      this.current += 1;
      return allow;
    }
    // The estimate falls as the previous window's weight shrinks. Solve
    // weight x older + newer + 1 <= limit for the time, in this window if it still has room,
    // else in the next one (where this window becomes the previous).
    const roomNow = this.current + 1 <= limit;
    const [older, newer, start] = roomNow
      ? [this.previous, this.current, this.windowStart]
      : [this.current, 0, this.windowStart + windowMs];
    const freeAt = start + windowMs * (1 - (limit - 1 - newer) / older);
    return reject(freeAt - nowMs);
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

export interface SubWindowConfig extends WindowConfig {
  /** Counters per window (Figma used 60: per-minute counters for an hourly limit). */
  readonly subWindows: number;
}

export class SubWindowCounter implements RateLimiter {
  /** Sub-window start (ms) and its count, oldest first. In Redis: one hash per key. */
  readonly buckets: { start: number; count: number }[] = [];
  readonly subMs: number;

  constructor(readonly config: SubWindowConfig) {
    this.subMs = config.windowMs / config.subWindows;
  }

  count(nowMs: number): number {
    this.evict(nowMs);
    return this.buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  }

  tryAcquire(nowMs: number): Decision {
    const { limit, windowMs } = this.config;
    let total = this.count(nowMs);
    if (total + 1 > limit) {
      // A sub-window stops counting once it lies wholly before nowMs - windowMs.
      for (const bucket of this.buckets) {
        total -= bucket.count;
        if (total + 1 <= limit) return reject(bucket.start + this.subMs + windowMs - nowMs);
      }
      return reject(this.subMs);
    }
    const start = Math.floor(nowMs / this.subMs) * this.subMs;
    const last = this.buckets.at(-1);
    if (last?.start === start) last.count += 1;
    else this.buckets.push({ start, count: 1 });
    return allow;
  }

  /** Keeps the sub-windows that overlap (nowMs - windowMs, nowMs]. */
  private evict(nowMs: number): void {
    const edge = nowMs - this.config.windowMs;
    while (this.buckets[0] && this.buckets[0].start + this.subMs <= edge) this.buckets.shift();
  }
}
