import { describe, expect, it } from "vitest";

import {
  barsShown,
  endStats,
  EVICTION_RUNS,
  RUN,
  SCENE_TIMING,
  summaryRatio,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/cache-eviction/simulation";

describe("cache-eviction scenes", () => {
  it("refuses SETs and evicts nothing under noeviction", () => {
    const run = EVICTION_RUNS.noeviction;
    expect(run.windows).toHaveLength(20);
    expect(run.evicted).toBe(0);
    expect(run.refused).toBeGreaterThan(19000);
    expect(run.policy).toBe("noeviction");
  });

  it("evicts instead of refusing under allkeys-lru, and LFU keeps more hits", () => {
    expect(EVICTION_RUNS.lru.refused).toBe(0);
    expect(EVICTION_RUNS.lru.evicted).toBeGreaterThan(0);
    expect(summaryRatio(RUN.lfu)).toBeGreaterThan(summaryRatio(RUN.lru));
    expect(summaryRatio(RUN.lru)).toBeGreaterThan(summaryRatio(RUN.random));
  });

  it("loses the hot keys to a scan under LRU but not under LFU", () => {
    const lru = EVICTION_RUNS.scanLru;
    const lfu = EVICTION_RUNS.scanLfu;
    expect(lru.scanBefore).toBe(12);
    expect(lru.hot!.after).toBeLessThan(lru.hot!.before / 2);
    expect(lfu.hot).toEqual({ before: 100, after: 100 });
    const drop = (run: typeof lru) =>
      run.windows[run.scanBefore! - 1]!.ratio - run.windows[run.scanBefore!]!.ratio;
    expect(drop(lru)).toBeGreaterThan(0.1);
    expect(drop(lfu)).toBeLessThan(0.03);
  });

  it("treats volatile-lru without TTLs like noeviction", () => {
    expect(endStats(RUN.volatileNoTtl)).toEqual(endStats(RUN.noeviction));
    expect(EVICTION_RUNS.volatileTtl.refused).toBe(0);
  });

  it("draws every bar by the end of the play time", () => {
    expect(barsShown(20, 0, SCENE_TIMING.playMs)).toBe(1);
    expect(barsShown(20, SCENE_TIMING.playMs, SCENE_TIMING.playMs)).toBe(20);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
