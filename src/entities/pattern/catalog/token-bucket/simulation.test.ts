import { describe, expect, it } from "vitest";

import {
  arrivalTimes,
  BURST_SCHEDULE,
  sendRateAt,
  THUMBNAIL_SCENARIO,
  TokenBucketRun,
} from "@/entities/pattern/catalog/token-bucket/simulation";

describe("token bucket simulation", () => {
  it("lays out the schedule: 2/s, a burst of 15 at 1.6 s, then 8/s", () => {
    const times = arrivalTimes(BURST_SCHEDULE);
    expect(times.slice(0, 5)).toEqual([0, 500, 1000, 1500, 1600]);
    expect(times.filter((t) => t >= 1600 && t < 2000)).toHaveLength(15);
    expect(times.filter((t) => t >= 3000 && t < 4000)).toHaveLength(8);
    expect([0, 1650, 3000, 4600].map((ms) => sendRateAt(BURST_SCHEDULE, ms))).toEqual([
      2, 107, 8, 0,
    ]);
  });

  describe("thumbnail", () => {
    const run = new TokenBucketRun(THUMBNAIL_SCENARIO.base);

    it("keeps the bucket nearly full while the client sends 2/s", () => {
      expect(run.tally(0, 1600)).toEqual({ sent: 4, allowed: 4 });
      expect(run.tokensAt(1599)).toBeGreaterThan(9);
    });

    it("spends the 10 saved tokens on the burst and rejects 5", () => {
      expect(run.tally(1600, 1800)).toEqual({ sent: 15, allowed: 10 });
      expect(run.tokensAt(1740)).toBeLessThan(1);
    });

    it("lets 5 of 8 per second through once the tokens are gone", () => {
      expect(run.tally(3000, 4000)).toEqual({ sent: 8, allowed: 5 });
    });

    it("never waits in reject mode", () => {
      expect(run.maxWait()).toBe(0);
      expect(run.waiting(1700)).toEqual([]);
    });
  });

  describe("wait mode", () => {
    const run = new TokenBucketRun({
      bucket: { rateLimit: 5, burstLimit: 5 },
      onEmpty: "wait",
      maxWaitMs: 1000,
      schedule: { segments: [], bursts: [{ atMs: 1000, count: 15, gapMs: 10 }] },
    });

    it("queues requests that find no token and sends them 1 / rateLimit apart", () => {
      expect(run.tally(1000, 1200)).toEqual({ sent: 15, allowed: 10 });
      const starts = run.started(1100, 3000).map((a) => a.startAt);
      expect(starts.slice(1).map((s, i) => s - starts[i]!)).toEqual([200, 200, 200, 200]);
      expect(run.waiting(1200)).toHaveLength(5);
      expect(run.tokensAt(1200)).toBeLessThan(0);
    });

    it("turns away requests that would wait longer than maxWaitMs", () => {
      expect(run.maxWait()).toBeLessThanOrEqual(1000);
      expect(run.arrivals.filter((a) => !a.allowed)).toHaveLength(5);
    });
  });
});
