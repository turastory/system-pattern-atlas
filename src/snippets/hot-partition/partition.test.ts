import { describe, expect, it } from "vitest";

import {
  adaptiveLimits,
  allShardKeys,
  calculatedShardKey,
  fnv1a,
  PartitionLimiter,
  partitionOf,
  randomShardKey,
} from "@/snippets/hot-partition/partition";

describe("hot partition helpers", () => {
  it("hashes with 32-bit FNV-1a", () => {
    expect(fnv1a("")).toBe(0x811c9dc5);
    expect(fnv1a("a")).toBe(0xe40c292c);
  });

  it("sends every request for one key to the same partition", () => {
    expect(partitionOf("song:7", 4)).toBe(3);
    expect(new Set(Array.from({ length: 10 }, () => partitionOf("song:7", 4))).size).toBe(1);
  });

  it("spreads one hot key's writes over its suffixed keys", () => {
    let seed = 0;
    const random = () => ((seed = (seed + 0.37) % 1), seed);
    const keys = Array.from({ length: 400 }, () => randomShardKey("song:7", 8, random));
    const partitions = new Set(keys.map((key) => partitionOf(key, 4)));
    expect(partitions.size).toBe(4);
    expect(allShardKeys("song:7", 8)).toContain(keys[0]);
  });

  it("computes the same suffix for the same attribute", () => {
    expect(calculatedShardKey("2014-07-09", "order-17", 200)).toBe(
      calculatedShardKey("2014-07-09", "order-17", 200),
    );
    expect(allShardKeys("2014-07-09", 3)).toEqual(["2014-07-09#0", "2014-07-09#1", "2014-07-09#2"]);
  });

  it("raises a hot partition to its demand within the table limit, as in DynamoDB's example", () => {
    expect(adaptiveLimits(100, [50, 50, 50, 150], { tableLimit: 400, partitionMax: 1000 })).toEqual(
      [100, 100, 100, 150],
    );
  });

  it("stops at the partition maximum and leaves limits alone past the table limit", () => {
    expect(adaptiveLimits(100, [25, 25, 25, 325], { tableLimit: 400, partitionMax: 250 })).toEqual([
      100, 100, 100, 250,
    ]);
    expect(adaptiveLimits(100, [50, 50, 50, 300], { tableLimit: 400, partitionMax: 1000 })).toEqual(
      [100, 100, 100, 100],
    );
  });

  it("throttles a partition past its limit and not the others", () => {
    const limiter = new PartitionLimiter(2, 100, 200);
    let served = [0, 0];
    for (let ms = 0; ms < 1000; ms += 5) {
      for (const [partition, every] of [
        [0, 5],
        [1, 10],
      ] as const)
        if (ms % every === 0 && limiter.tryAcquire(partition, ms))
          served = served.map((count, index) => (index === partition ? count + 1 : count));
    }
    expect(served[0]).toBeLessThanOrEqual(120);
    expect(served[1]).toBe(100);
    limiter.setLimits([200, 100]);
    expect(limiter.limit(0)).toBe(200);
  });
});
