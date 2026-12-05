import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  ratesAt,
  simulate,
  THUMBNAIL_SCENARIO,
  throttledAtEnd,
} from "@/entities/pattern/catalog/hot-partition/simulation";
import { partitionOf } from "@/snippets/hot-partition/partition";

describe("hot partition simulation", () => {
  it("sends the configured rate and places keys with partitionOf", () => {
    const run = simulate(BASE_PARAMS);
    expect(run.writes).toHaveLength((BASE_PARAMS.ratePerSecond * BASE_PARAMS.runMs) / 1000);
    for (const write of run.writes.slice(0, 50))
      expect(write.partition).toBe(partitionOf(write.key, BASE_PARAMS.partitions));
  });

  it("keeps the hot key on partition 4", () => {
    const run = simulate(BASE_PARAMS);
    expect(new Set(run.writes.filter((write) => write.isHot).map((w) => w.partition))).toEqual(
      new Set([3]),
    );
  });

  it("throttles only the partition over its limit", () => {
    const run = simulate(BASE_PARAMS);
    const throttledOn = new Set(run.writes.filter((w) => w.isThrottled).map((w) => w.partition));
    expect(throttledOn).toEqual(new Set([3]));
  });

  it("sends every new id to the last partition with range partitioning", () => {
    const run = simulate({ ...BASE_PARAMS, partitioning: "range" });
    expect(run.writes.every((write) => write.partition === 3)).toBe(true);
  });

  it("raises the hot partition's limit with adaptive capacity, never past partitionMax", () => {
    const run = simulate({ ...BASE_PARAMS, ratePerSecond: 400, hotShare: 0.75, adaptive: true });
    const limits = run.ticks.map((tick) => tick.limits[3] ?? 0);
    expect(Math.max(...limits)).toBe(BASE_PARAMS.partitionMax);
    expect(run.ticks[0]?.limits).toEqual([100, 100, 100, 100]);
  });

  it("spreads the hot key over its suffixes", () => {
    const run = simulate({ ...BASE_PARAMS, suffixes: 8 });
    const partitions = new Set(run.writes.filter((w) => w.isHot).map((w) => w.partition));
    expect(partitions.size).toBe(4);
  });

  it("replays the thumbnail run the same way and throttles at the still frame", () => {
    const first = simulate(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed);
    expect(simulate(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed)).toEqual(first);
    expect(ratesAt(first, THUMBNAIL_SCENARIO.stillAtMs)[3]?.throttled).toBeGreaterThan(0);
    expect(throttledAtEnd(first)).toBe(49);
  });
});
