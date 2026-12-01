import { describe, expect, it } from "vitest";

import {
  LoadSheddingSimulation,
  offeredRps,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type Bucket,
} from "@/entities/pattern/catalog/load-shedding/simulation";

const base = THUMBNAIL_SCENARIO.base;
const WARMUP = THUMBNAIL_SCENARIO.warmupMs;

/** Goodput (answers within the client's timeout) between two loop times. */
function goodput(buckets: readonly Bucket[], fromMs: number, toMs: number): number {
  return buckets
    .filter((b) => b.startMs >= WARMUP + fromMs && b.startMs < WARMUP + toMs)
    .reduce((sum, b) => sum + b.counters.ok, 0);
}

function bucketAt(buckets: readonly Bucket[], loopMs: number): Bucket | undefined {
  return buckets.find((b) => b.startMs === WARMUP + loopMs);
}

describe("load shedding simulation", () => {
  it("follows the offered-load curve", () => {
    expect(offeredRps(base.load, 0)).toBe(120);
    expect(offeredRps(base.load, WARMUP + 3000)).toBe(180);
    expect(offeredRps(base.load, WARMUP + 6000)).toBe(240);
    expect(offeredRps(base.load, WARMUP + 10_000)).toBe(120);
  });

  it("pins the limit to min_concurrency until 50 requests measured minRTT, then grows it", () => {
    const simulation = new LoadSheddingSimulation({ ...base, mode: "adaptive-concurrency" });
    const limits: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      simulation.advance(100);
      limits.push(simulation.controller!.concurrencyLimit);
    }
    expect(limits).toEqual([
      3, 3, 3, 3, 3, 3, 3, 3, 3, 5, 8, 13, 20, 30, 43, 61, 84, 115, 155, 207,
    ]);
    // 3 in flight x ~50 ms is ~60/s of the 120/s offered, so about half is rejected meanwhile.
    expect(simulation.counters.rejected).toBeGreaterThan(50);
  });

  describe("thumbnail: offered load climbs from 120/s to 240/s (capacity ~160/s)", () => {
    it("without shedding, the queue grows until every answer is late and goodput is 0", () => {
      const simulation = replayThumbnail("none", 7000);
      expect(simulation.queue).toHaveLength(296);
      expect(bucketAt(simulation.buckets, 6500)?.counters).toMatchObject({
        ok: 0,
        timeout: 120,
        wasted: 82,
      });
    });

    it("without shedding, goodput stays 0 after the load falls below capacity", () => {
      const simulation = replayThumbnail("none", 12_000);
      expect(goodput(simulation.buckets, 9000, 12_000)).toBe(0);
      expect(simulation.queue).toHaveLength(338);
      expect(simulation.counters).toEqual({
        offered: 2400,
        ok: 1126,
        rejected: 0,
        dropped: 0,
        timeout: 1154,
        wasted: 928,
      });
    });

    it("adaptive_concurrency rejects the excess with 503 and keeps latency near minRTT", () => {
      const simulation = replayThumbnail("adaptive-concurrency", 7000);
      const controller = simulation.controller!;
      expect(controller.concurrencyLimit).toBe(14);
      expect(controller.gauges).toMatchObject({ minRttMs: 60, sampleRttMs: 90 });
      expect(simulation.queue).toHaveLength(5);
      const overload = bucketAt(simulation.buckets, 6500);
      expect(overload?.counters).toMatchObject({ offered: 120, ok: 82, rejected: 40, timeout: 0 });
      expect(overload?.latencyP90).toBe(100);
    });

    it("adaptive_concurrency queues a while first: its limit drifted to max_concurrency_limit", () => {
      expect(replayThumbnail("adaptive-concurrency", 2000).controller!.concurrencyLimit).toBe(1000);
      const rampEnd = bucketAt(replayThumbnail("adaptive-concurrency", 4000).buckets, 3500);
      expect(rampEnd?.latencyP90).toBe(240);
      // The guide's "up to 270 ms for about 1.5 s": p90 peaks in the 4.0 s bucket, then settles.
      const after = replayThumbnail("adaptive-concurrency", 5000).buckets;
      expect([3000, 3500, 4000, 4500].map((ms) => bucketAt(after, ms)?.latencyP90)).toEqual([
        130, 240, 270, 110,
      ]);
    });

    it("dropping requests older than maxQueueMs keeps goodput but not latency", () => {
      const simulation = replayThumbnail("queue-timeout", 12_000);
      expect(bucketAt(simulation.buckets, 6500)?.latencyP90).toBe(560);
      expect(simulation.counters).toEqual({
        offered: 2400,
        ok: 2016,
        rejected: 0,
        dropped: 379,
        timeout: 0,
        wasted: 0,
      });
    });

    it("keeps goodput near capacity during overload only with shedding", () => {
      const runs = (["none", "queue-timeout", "adaptive-concurrency"] as const).map((mode) =>
        goodput(replayThumbnail(mode, 12_000).buckets, 4000, 9000),
      );
      // 5 s at ~160/s is ~800.
      expect(runs).toEqual([347, 794, 790]);
    });
  });
});
