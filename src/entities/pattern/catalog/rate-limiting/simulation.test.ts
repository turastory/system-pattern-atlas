import { describe, expect, it } from "vitest";

import {
  ALGORITHMS,
  rateAt,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type Algorithm,
  type Bucket,
} from "@/entities/pattern/catalog/rate-limiting/simulation";

function allowedBetween(
  buckets: readonly Bucket[],
  algorithm: Algorithm,
  fromMs: number,
  toMs: number,
): number {
  return buckets
    .filter((b) => b.startMs >= fromMs && b.startMs < toMs)
    .reduce((sum, b) => sum + b.allowed[algorithm], 0);
}

function perAlgorithm(f: (a: Algorithm) => number): Record<Algorithm, number> {
  return Object.fromEntries(ALGORITHMS.map((a) => [a, f(a)])) as Record<Algorithm, number>;
}

describe("rate limiting simulation", () => {
  const schedule = THUMBNAIL_SCENARIO.base.schedule;

  it("follows the client's schedule", () => {
    expect([0, 1750, 2000, 2250, 4000, 6000].map((ms) => rateAt(schedule, ms))).toEqual([
      2, 40, 40, 2, 20, 2,
    ]);
  });

  it("lets every request through while the client stays under 10/s", () => {
    const simulation = replayThumbnail(1700);
    for (const algorithm of ALGORITHMS) {
      expect(simulation.counters[algorithm].rejected).toBe(0);
    }
  });

  describe("thumbnail: a burst of 20 across the 2 s boundary", () => {
    const simulation = replayThumbnail(2400);
    const burst = perAlgorithm((a) => allowedBetween(simulation.buckets, a, 1700, 2300));

    it("fixed window lets 10 through on each side of the boundary", () => {
      expect(burst["fixed-window"]).toBe(18);
      expect(allowedBetween(simulation.buckets, "fixed-window", 2000, 2300)).toBe(10);
    });

    it("token bucket spends its saved tokens, then 1 per 100 ms", () => {
      expect(burst["token-bucket"]).toBe(14);
      expect(simulation.buckets.find((b) => b.startMs === 2100)?.allowed["token-bucket"]).toBe(1);
    });

    it("sliding window counter keeps the last second near 10", () => {
      expect(burst["sliding-window"]).toBe(10);
    });
  });

  describe("thumbnail: a steady 20/s from 4 s to 6 s", () => {
    const simulation = replayThumbnail(7000);

    it("token bucket passes its 10 saved tokens plus 10/s, evenly", () => {
      expect(allowedBetween(simulation.buckets, "token-bucket", 4000, 6000)).toBe(29);
      const lastSecond = simulation.buckets.filter((b) => b.startMs >= 5000 && b.startMs < 6000);
      expect(lastSecond.map((b) => b.allowed["token-bucket"])).toEqual([
        1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
      ]);
    });

    it("fixed window lets 10 through early in each second and rejects the rest", () => {
      expect(allowedBetween(simulation.buckets, "fixed-window", 4000, 6000)).toBe(20);
      expect(allowedBetween(simulation.buckets, "fixed-window", 4500, 4900)).toBe(0);
    });

    it("lets at most about 2 x limit through in any 1 s span, except the sliding window", () => {
      expect(simulation.peakPerSecond).toEqual({
        "token-bucket": 19,
        "fixed-window": 19,
        "sliding-window": 11,
      });
    });

    it("counts the whole run", () => {
      expect(simulation.counters).toEqual({
        "token-bucket": { allowed: 52, rejected: 17 },
        "fixed-window": { allowed: 46, rejected: 23 },
        "sliding-window": { allowed: 37, rejected: 32 },
      });
    });
  });
});
