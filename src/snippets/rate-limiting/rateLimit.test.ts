import { describe, expect, it } from "vitest";

import {
  FixedWindow,
  KeyedLimiter,
  SlidingWindowCounter,
  TokenBucket,
  tooManyRequests,
  type RateLimiter,
} from "@/snippets/rate-limiting/rateLimit";

/** Sends `count` requests at `nowMs`; returns how many were allowed. */
function burst(limiter: RateLimiter, nowMs: number, count: number): number {
  let allowed = 0;
  for (let i = 0; i < count; i += 1) if (limiter.tryAcquire(nowMs).allowed) allowed += 1;
  return allowed;
}

describe("TokenBucket", () => {
  const config = { maxTokens: 10, tokensPerFill: 10, fillIntervalMs: 1000 };

  it("starts full, so an idle client can send max_tokens at once", () => {
    const bucket = new TokenBucket(config, 0);
    expect(burst(bucket, 0, 15)).toBe(10);
  });

  it("refills continuously at tokens_per_fill / fill_interval", () => {
    const bucket = new TokenBucket(config, 0);
    burst(bucket, 0, 10);
    expect(bucket.tokens(50)).toBeCloseTo(0.5);
    expect(burst(bucket, 99, 1)).toBe(0);
    expect(burst(bucket, 100, 2)).toBe(1);
  });

  it("never holds more than max_tokens", () => {
    const bucket = new TokenBucket(config, 0);
    expect(bucket.tokens(60_000)).toBe(10);
  });

  it("says how long until the next token", () => {
    const bucket = new TokenBucket(config, 0);
    burst(bucket, 0, 10);
    expect(bucket.tryAcquire(30)).toEqual({ allowed: false, retryAfterMs: 70 });
  });
});

describe("FixedWindow", () => {
  const config = { limit: 10, windowMs: 1000 };

  it("allows `limit` per window and resets at the boundary", () => {
    const window = new FixedWindow(config);
    expect(burst(window, 100, 12)).toBe(10);
    expect(window.tryAcquire(400)).toEqual({ allowed: false, retryAfterMs: 600 });
    expect(burst(window, 1000, 12)).toBe(10);
  });

  it("lets 2 x limit through around a boundary", () => {
    const window = new FixedWindow(config);
    expect(burst(window, 990, 10) + burst(window, 1000, 10)).toBe(20);
  });
});

describe("SlidingWindowCounter", () => {
  const config = { limit: 50, windowMs: 60_000 };

  it("weights the previous window by how much of it is still in range (Cloudflare's example)", () => {
    const counter = new SlidingWindowCounter(config);
    burst(counter, 0, 42);
    burst(counter, 75_000, 18);
    // 42 x (60 - 15) / 60 + 18 = 49.5
    expect(counter.estimate(75_000)).toBeCloseTo(49.5);
    expect(counter.tryAcquire(75_000).allowed).toBe(false);
  });

  it("does not let 2 x limit through around a boundary", () => {
    const counter = new SlidingWindowCounter({ limit: 10, windowMs: 1000 });
    expect(burst(counter, 990, 10) + burst(counter, 1000, 10)).toBe(10);
  });

  it("says when the estimate falls low enough", () => {
    const counter = new SlidingWindowCounter({ limit: 10, windowMs: 1000 });
    burst(counter, 990, 10);
    // At 1000 the previous window weighs 10; 10 x (1 - e) + 1 <= 10 needs e >= 0.1.
    const decision = counter.tryAcquire(1000);
    expect(decision).toEqual({ allowed: false, retryAfterMs: 100 });
    expect(counter.tryAcquire(1000 + decision.retryAfterMs).allowed).toBe(true);
  });

  it("forgets a window two windows back", () => {
    const counter = new SlidingWindowCounter({ limit: 10, windowMs: 1000 });
    burst(counter, 500, 10);
    expect(counter.estimate(2500)).toBe(0);
  });
});

describe("KeyedLimiter", () => {
  it("keeps a separate limiter per client", () => {
    const limiter = new KeyedLimiter(() => new FixedWindow({ limit: 2, windowMs: 1000 }));
    const decisions = ["a", "a", "a", "b"].map((key) => limiter.tryAcquire(key, 0).allowed);
    expect(decisions).toEqual([true, true, false, true]);
  });
});

describe("tooManyRequests", () => {
  it("answers 429 with Retry-After in whole seconds, rounded up", () => {
    expect(tooManyRequests({ allowed: false, retryAfterMs: 70 })).toEqual({
      status: 429,
      headers: { "retry-after": "1" },
    });
    expect(tooManyRequests({ allowed: false, retryAfterMs: 2001 }).headers["retry-after"]).toBe(
      "3",
    );
  });
});
