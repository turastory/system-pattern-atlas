import { describe, expect, it } from "vitest";

import { refill, TokenBucket } from "@/snippets/token-bucket/tokenBucket";

const config = { rateLimit: 5, burstLimit: 10 };

function taken(bucket: TokenBucket, nowMs: number, count: number): number {
  let allowed = 0;
  for (let i = 0; i < count; i += 1) if (bucket.tryTake(nowMs).allowed) allowed += 1;
  return allowed;
}

describe("TokenBucket.tryTake", () => {
  it("starts full, so an idle client can send burstLimit at once", () => {
    expect(taken(new TokenBucket(config, 0), 0, 15)).toBe(10);
  });

  it("refills continuously at rateLimit per second", () => {
    const bucket = new TokenBucket(config, 0);
    taken(bucket, 0, 10);
    expect(bucket.tokens(100)).toBeCloseTo(0.5);
    expect(bucket.tryTake(100)).toEqual({ allowed: false, retryAfterMs: 100 });
    expect(taken(bucket, 200, 2)).toBe(1);
  });

  it("never holds more than burstLimit", () => {
    expect(new TokenBucket(config, 0).tokens(60_000)).toBe(10);
  });

  it("lets at most burstLimit + rateLimit x T through in a span T", () => {
    const bucket = new TokenBucket(config, 0);
    let allowed = 0;
    for (let ms = 0; ms <= 2000; ms += 10) allowed += taken(bucket, ms, 1);
    expect(allowed).toBe(10 + 5 * 2);
  });
});

describe("TokenBucket with fillIntervalMs", () => {
  const timer = { rateLimit: 5, burstLimit: 5, fillIntervalMs: 1000 };

  it("adds rateLimit x interval tokens at each interval end, not in between", () => {
    expect(refill(timer, 0, 0, 999)).toBe(0);
    expect(refill(timer, 0, 999, 1000)).toBe(5);
    expect(refill(timer, 0, 500, 2500)).toBe(5);
  });

  it("says the wait lasts until the next fill", () => {
    const bucket = new TokenBucket(timer, 0);
    taken(bucket, 0, 5);
    expect(bucket.tryTake(300)).toEqual({ allowed: false, retryAfterMs: 700 });
    expect(taken(bucket, 1000, 6)).toBe(5);
  });
});

describe("TokenBucket.reserve", () => {
  it("takes a token now and spaces the waits 1 / rateLimit apart", () => {
    const bucket = new TokenBucket({ rateLimit: 5, burstLimit: 2 }, 0);
    const waits = [0, 0, 0, 0].map(() => bucket.reserve(0).waitMs);
    expect(waits).toEqual([0, 0, 200, 400]);
    expect(bucket.tokens(0)).toBe(-2);
  });

  it("turns away a request that would wait longer than maxWaitMs and takes nothing", () => {
    const bucket = new TokenBucket({ rateLimit: 5, burstLimit: 1 }, 0);
    bucket.reserve(0, 300);
    bucket.reserve(0, 300);
    expect(bucket.reserve(0, 300)).toEqual({ ok: false, waitMs: 400 });
    expect(bucket.tokens(0)).toBe(-1);
  });
});
