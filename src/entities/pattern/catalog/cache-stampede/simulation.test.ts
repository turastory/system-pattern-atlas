import { describe, expect, it } from "vitest";

import {
  CacheStampedeSimulation,
  DEFAULT_PARAMS,
  EXPIRES_AT_MS,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/cache-stampede/simulation";

function run(change: Partial<SimulationParams>, ms = 9000, seed = 1) {
  const simulation = new CacheStampedeSimulation({ ...DEFAULT_PARAMS, ...change }, seed);
  simulation.advance(ms);
  return simulation;
}

describe("cache stampede simulation", () => {
  it("answers every request from the cache while the entry is fresh", () => {
    const simulation = run({}, EXPIRES_AT_MS);
    expect(simulation.totals()).toMatchObject({ requests: 400, hits: 400, queries: 0 });
    expect(simulation.cacheState()).toBe("expired");
  });

  it("without defenses sends every request of the recompute window to the database", () => {
    // 200 requests/s x 0.5 s recompute = 100 queries, the paper's rate x recompute time.
    const totals = run({}).totals();
    expect(totals).toMatchObject({ requests: 1800, hits: 1700, queries: 100 });
    expect(totals.queriesByKind.load).toBe(100);
    // A pool of 10 runs the 100 queries in 10 rounds of 0.5 s.
    expect(totals.dbBusyUntil).toBe(7000);
    expect(totals.maxLatencyMs).toBe(4550);
  });

  it("the stampede grows with the request rate and the recompute time", () => {
    expect(run({ requestsPerSecond: 100 }).totals().queries).toBe(50);
    expect(run({ recomputeMs: 1000 }).totals().queries).toBe(200);
  });

  it("with proxy_cache_lock runs one query and the rest wait for it", () => {
    const simulation = run({ proxyCacheLock: true });
    expect(simulation.totals()).toMatchObject({ queries: 1, maxLatencyMs: 500, dbBusyUntil: 2500 });
    expect(Math.max(...simulation.ticks.map((tick) => tick.waiting))).toBe(90);
  });

  it("with proxy_cache_use_stale updating answers at once and updates in the background", () => {
    const totals = run({ useStaleUpdating: true }).totals();
    expect(totals).toMatchObject({ stale: 100, queries: 1, maxLatencyMs: 0 });
    expect(totals.queriesByKind.background).toBe(1);
  });

  it("stale serving does not help a cold key, the lock does", () => {
    expect(run({ scenario: "cold-start", useStaleUpdating: true }).totals().queries).toBe(100);
    expect(run({ scenario: "cold-start", proxyCacheLock: true }).totals().queries).toBe(1);
  });

  it("with XFetch (beta 1) refreshes before expiry so no request misses", () => {
    const simulation = run({ beta: 1 });
    const totals = simulation.totals();
    expect(totals.queriesByKind).toEqual({ load: 0, early: 5, background: 0, uncached: 0 });
    expect(simulation.ticks.every((tick) => tick.cache === "fresh")).toBe(true);
    expect(run({ beta: 1, proxyCacheLock: true }).totals().queries).toBe(2);
  });

  it("past proxy_cache_lock_timeout waiters query the database themselves, uncached", () => {
    const totals = run({ proxyCacheLock: true, recomputeMs: 7000 }).totals();
    expect(totals.queriesByKind).toEqual({ load: 2, early: 0, background: 0, uncached: 399 });
  });

  it("exposes the queries the database runs and queues for the stage", () => {
    const simulation = run({}, 2600);
    const { running, queued } = simulation.queries();
    expect(running).toHaveLength(DEFAULT_PARAMS.dbPool);
    expect(queued.length).toBeGreaterThan(50);
    expect(running.every((query) => query.startedAt !== null)).toBe(true);
  });

  it("replays the thumbnail: 100 queries without the lock, 1 with it", () => {
    const [plain, locked] = THUMBNAIL_SCENARIO.runs.map((params) => {
      const simulation = new CacheStampedeSimulation(params);
      simulation.advance(THUMBNAIL_SCENARIO.periodMs);
      return simulation.totals();
    });
    expect(plain!.queries).toBe(100);
    expect(locked!.queries).toBe(1);
    expect(plain!.dbBusyUntil).toBeLessThan(THUMBNAIL_SCENARIO.periodMs);
  });
});
