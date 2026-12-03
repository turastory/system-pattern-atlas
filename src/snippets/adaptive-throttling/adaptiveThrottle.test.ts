import { describe, expect, it } from "vitest";

import {
  AdaptiveThrottle,
  rejectProbability,
  SRE_BOOK,
} from "@/snippets/adaptive-throttling/adaptiveThrottle";

describe("rejectProbability", () => {
  it("is 0 until requests reach K x accepts, then rises toward 1", () => {
    expect(rejectProbability(100, 100, 2)).toBe(0);
    expect(rejectProbability(200, 100, 2)).toBe(0);
    expect(rejectProbability(300, 100, 2)).toBeCloseTo(100 / 301);
    expect(rejectProbability(1000, 0, 2)).toBeCloseTo(1000 / 1001);
  });

  it("rejects more with a lower K", () => {
    expect(rejectProbability(300, 100, 1.1)).toBeGreaterThan(rejectProbability(300, 100, 2));
  });
});

describe("AdaptiveThrottle", () => {
  it("defaults to the book's two-minute window and K = 2", () => {
    expect(SRE_BOOK).toEqual({ k: 2, windowMs: 120_000, bucketMs: 1_000 });
  });

  it("counts every attempt in requests and only backend accepts in accepts", () => {
    const throttle = new AdaptiveThrottle({ k: 2, windowMs: 10_000, bucketMs: 1_000 });
    for (let i = 0; i < 30; i += 1) {
      throttle.allow(0, 0.99);
      if (i < 10) throttle.accepted(0);
    }
    expect(throttle.counts(0)).toEqual({ requests: 30, accepts: 10 });
    expect(throttle.probability(0)).toBeCloseTo(10 / 31);
    expect(throttle.allow(0, 0.1)).toBe(false);
    expect(throttle.allow(0, 0.9)).toBe(true);
    expect(throttle.counts(0).requests).toBe(32);
  });

  it("forgets counts older than the window, bucket by bucket", () => {
    const throttle = new AdaptiveThrottle({ k: 2, windowMs: 3_000, bucketMs: 1_000 });
    for (let i = 0; i < 10; i += 1) throttle.allow(500, 0.99);
    expect(throttle.counts(2_900).requests).toBe(10);
    expect(throttle.counts(3_000).requests).toBe(0);
    expect(throttle.probability(3_000)).toBe(0);
  });
});
