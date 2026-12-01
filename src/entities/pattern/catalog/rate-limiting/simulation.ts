import {
  CONFIG_NAMES,
  FixedWindow,
  SlidingWindowCounter,
  TokenBucket,
  type RateLimiter,
  type TokenBucketConfig,
  type WindowConfig,
} from "@/snippets/rate-limiting/rateLimit";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): one bursty client, three limiters side by side,
 * each allowing 10 requests/s.
 * - Start: the client sends 2 requests/s; every limiter lets them all through.
 * - Event: from 1.75 s to 2.25 s it bursts at 40/s across the 2 s window boundary (20 requests),
 *   then from 4 s to 6 s it sends a steady 20/s.
 * - Notice: in the burst the fixed window lets 18 of 20 through (10 on each side of the boundary),
 *   the token bucket 14 (its saved tokens, then 1 per 100 ms), the sliding window counter 10.
 *   Under the steady 20/s the token bucket spaces requests evenly while the fixed window lets 10
 *   go in the first half of each second and rejects the rest.
 */

/**
 * Rate limiting simulation: one client sends requests on a schedule; each request is offered to
 * three limiters from the TypeScript example at once, so the stage can compare their decisions.
 *
 * Model rules (one tick is 10 ms):
 * - Requests arrive evenly at the schedule's rate. A rejected request gets 429 and is not retried.
 * - TokenBucket uses Envoy local_ratelimit's token_bucket fields; FixedWindow and
 *   SlidingWindowCounter use `limit` requests per `windowMs`.
 */

export { CONFIG_NAMES };

export const TICK_MS = 10;
/** Width of one chart bucket. */
export const BUCKET_MS = 100;

export const ALGORITHMS = ["token-bucket", "fixed-window", "sliding-window"] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

/** The client sends `rps` requests/s from `fromMs` until the next segment. */
export interface Segment {
  readonly fromMs: number;
  readonly rps: number;
}

export interface SimulationParams {
  /** Envoy local_ratelimit token_bucket, as in envoy.yaml. */
  readonly tokenBucket: TokenBucketConfig;
  /** For the fixed and sliding windows. */
  readonly window: WindowConfig;
  readonly schedule: readonly Segment[];
}

export interface Arrival {
  readonly id: number;
  readonly at: number;
  readonly allowed: { readonly [A in Algorithm]: boolean };
}

export interface Counters {
  allowed: number;
  rejected: number;
}

/** One chart bucket of BUCKET_MS: requests sent and let through per algorithm. */
export interface Bucket {
  readonly startMs: number;
  readonly sent: number;
  readonly allowed: { readonly [A in Algorithm]: number };
}

/** Limiter state for drawing. */
export interface LimiterView {
  /** Token bucket: tokens left. */
  readonly tokens: number;
  /** Fixed window: requests counted in the current window, and when it started. */
  readonly fixedUsed: number;
  readonly fixedWindowStart: number;
  /** Sliding window counter: the weighted estimate. */
  readonly slidingEstimate: number;
}

export function rateAt(schedule: readonly Segment[], ms: number): number {
  let rps = 0;
  for (const segment of schedule) if (segment.fromMs <= ms) rps = segment.rps;
  return rps;
}

/** Arrivals kept for drawing and for the peak counts. */
const RECENT_MS = 3000;

export class RateLimitingSimulation {
  now = 0;
  readonly recent: Arrival[] = [];
  readonly counters: { [A in Algorithm]: Counters } = {
    "token-bucket": { allowed: 0, rejected: 0 },
    "fixed-window": { allowed: 0, rejected: 0 },
    "sliding-window": { allowed: 0, rejected: 0 },
  };
  /** Most requests let through within any 1 s span. */
  readonly peakPerSecond: { [A in Algorithm]: number } = {
    "token-bucket": 0,
    "fixed-window": 0,
    "sliding-window": 0,
  };
  readonly buckets: Bucket[] = [];
  readonly tokenBucket: TokenBucket;
  readonly fixedWindow: FixedWindow;
  readonly slidingWindow: SlidingWindowCounter;
  private readonly limiters: { readonly [A in Algorithm]: RateLimiter };
  private arrivalDebt = 0;
  private nextId = 1;
  private bucketSent = 0;
  private bucketAllowed = { "token-bucket": 0, "fixed-window": 0, "sliding-window": 0 };

  constructor(readonly params: SimulationParams) {
    this.tokenBucket = new TokenBucket(params.tokenBucket, 0);
    this.fixedWindow = new FixedWindow(params.window);
    this.slidingWindow = new SlidingWindowCounter(params.window);
    this.limiters = {
      "token-bucket": this.tokenBucket,
      "fixed-window": this.fixedWindow,
      "sliding-window": this.slidingWindow,
    };
  }

  get view(): LimiterView {
    const { windowMs } = this.params.window;
    return {
      tokens: this.tokenBucket.tokens(this.now),
      fixedUsed: this.fixedWindow.used(this.now),
      fixedWindowStart: Math.floor(this.now / windowMs) * windowMs,
      slidingEstimate: this.slidingWindow.estimate(this.now),
    };
  }

  /** Moves the clock forward by whole ticks. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick();
    while ((this.recent[0]?.at ?? Infinity) < this.now - RECENT_MS) this.recent.shift();
  }

  private tick(): void {
    this.now += TICK_MS;
    this.arrivalDebt += (rateAt(this.params.schedule, this.now) * TICK_MS) / 1000;
    while (this.arrivalDebt >= 1) {
      this.arrivalDebt -= 1;
      this.arrive();
    }
    if (this.now % BUCKET_MS === 0) {
      this.buckets.push({
        startMs: this.now - BUCKET_MS,
        sent: this.bucketSent,
        allowed: this.bucketAllowed,
      });
      this.bucketSent = 0;
      this.bucketAllowed = { "token-bucket": 0, "fixed-window": 0, "sliding-window": 0 };
    }
  }

  private arrive(): void {
    const decide = (algorithm: Algorithm): boolean => {
      const { allowed } = this.limiters[algorithm].tryAcquire(this.now);
      this.counters[algorithm][allowed ? "allowed" : "rejected"] += 1;
      if (allowed) this.bucketAllowed[algorithm] += 1;
      return allowed;
    };
    this.recent.push({
      id: this.nextId++,
      at: this.now,
      allowed: {
        "token-bucket": decide("token-bucket"),
        "fixed-window": decide("fixed-window"),
        "sliding-window": decide("sliding-window"),
      },
    });
    this.bucketSent += 1;
    for (const algorithm of ALGORITHMS) {
      const inLastSecond = this.recent.filter(
        (a) => a.allowed[algorithm] && a.at > this.now - 1000,
      ).length;
      this.peakPerSecond[algorithm] = Math.max(this.peakPerSecond[algorithm], inLastSecond);
    }
  }
}

/** 10 requests/s for every limiter; the client idles, bursts across a boundary, then floods. */
export const THUMBNAIL_SCENARIO = {
  base: {
    tokenBucket: { maxTokens: 10, tokensPerFill: 10, fillIntervalMs: 1000 },
    window: { limit: 10, windowMs: 1000 },
    schedule: [
      { fromMs: 0, rps: 2 },
      { fromMs: 1750, rps: 40 },
      { fromMs: 2250, rps: 2 },
      { fromMs: 4000, rps: 20 },
      { fromMs: 6000, rps: 2 },
    ],
  },
  periodMs: 7_000,
  /** Shown when motion is reduced: just after the burst crossed the 2 s boundary. */
  stillAtMs: 2_400,
} as const satisfies { base: SimulationParams; periodMs: number; stillAtMs: number };

/** Replays the thumbnail scenario up to `ms`, in 50 ms steps. */
export function replayThumbnail(ms: number): RateLimitingSimulation {
  const simulation = new RateLimitingSimulation(THUMBNAIL_SCENARIO.base);
  const step = 50;
  while (simulation.now + step <= ms) simulation.advance(step);
  return simulation;
}
