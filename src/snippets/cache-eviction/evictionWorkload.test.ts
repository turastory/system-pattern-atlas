import { describe, expect, it } from "vitest";

import {
  cacheAsideRead,
  hitRatio,
  seededRandom,
  zipfKeys,
  zipfShare,
  type Cache,
} from "@/snippets/cache-eviction/evictionWorkload";

/** A cache that holds `limit` keys and refuses writes past it, like noeviction. */
function refusingCache(limit: number): Cache & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    get: async (key) => values.get(key) ?? null,
    async set(key, value) {
      if (!values.has(key) && values.size >= limit) return false;
      values.set(key, value);
      return true;
    },
  };
}

describe("cache-eviction workload", () => {
  it("repeats the same stream for the same seed", () => {
    const a = zipfKeys(1000, 1, 7);
    const b = zipfKeys(1000, 1, 7);
    const first = Array.from({ length: 50 }, a);
    expect(Array.from({ length: 50 }, b)).toEqual(first);
    expect(seededRandom(1)()).not.toBe(seededRandom(2)());
  });

  it("sends most requests to the most popular ranks", () => {
    const next = zipfKeys(20000, 1, 7);
    let top = 0;
    const draws = 20000;
    for (let i = 0; i < draws; i++) if (next() < 100) top++;
    const expected = zipfShare(20000, 1, 100);
    expect(expected).toBeGreaterThan(0.45);
    expect(Math.abs(top / draws - expected)).toBeLessThan(0.02);
  });

  it("reads through the cache and reports refused writes", async () => {
    const cache = refusingCache(1);
    const load = (key: string) => `value of ${key}`;
    expect(await cacheAsideRead(cache, "a", load)).toEqual({
      hit: false,
      stored: true,
      value: "value of a",
    });
    expect((await cacheAsideRead(cache, "a", load)).hit).toBe(true);
    expect((await cacheAsideRead(cache, "b", load)).stored).toBe(false);
    expect(hitRatio(1, 3)).toBeCloseTo(1 / 3);
    expect(hitRatio(0, 0)).toBe(0);
  });
});
