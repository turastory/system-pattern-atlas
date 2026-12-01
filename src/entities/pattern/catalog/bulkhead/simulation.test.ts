import { describe, expect, it } from "vitest";

import {
  BulkheadSimulation,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type Fault,
  type SimulationParams,
} from "@/entities/pattern/catalog/bulkhead/simulation";

const base: SimulationParams = THUMBNAIL_SCENARIO.base;
const INVENTORY_SLOW: Fault = { slow: "inventory", slowLatencyMs: 3000 };

describe("bulkhead simulation", () => {
  it("answers every call when healthy, using a few permits (20/s x ~50 ms)", () => {
    const simulation = new BulkheadSimulation(base);
    simulation.advance(10_000);
    expect(simulation.counters).toEqual({
      inventory: { success: 200, timeout: 0, rejected: 0 },
      pricing: { success: 199, timeout: 0, rejected: 0 },
    });
    expect(simulation.peakActive).toEqual({ shared: 3 });
  });

  describe("thumbnail: inventory slow from 2 s to 5.5 s", () => {
    it("in a shared pool, inventory takes every permit and pricing is rejected too", () => {
      const simulation = replayThumbnail("shared", 5500);
      expect(simulation.counters).toEqual({
        inventory: { success: 41, timeout: 20, rejected: 30 },
        pricing: { success: 60, timeout: 0, rejected: 50 },
      });
      const [pool] = simulation.poolViews;
      expect(pool?.running).toHaveLength(20);
      expect(pool?.running.every((call) => call.dependency === "inventory")).toBe(true);
    });

    it("with a pool per dependency, only inventory's own calls are rejected", () => {
      const simulation = replayThumbnail("per-dependency", 5500);
      expect(simulation.counters).toEqual({
        inventory: { success: 41, timeout: 10, rejected: 50 },
        pricing: { success: 109, timeout: 0, rejected: 0 },
      });
      expect(simulation.peakActive).toEqual({ inventory: 10, pricing: 2 });
    });

    it("frees the permits once inventory answers again", () => {
      for (const isolation of ["shared", "per-dependency"] as const) {
        const simulation = replayThumbnail(isolation, 8000);
        const running = simulation.poolViews.reduce((sum, pool) => sum + pool.running.length, 0);
        expect(running).toBeLessThanOrEqual(4);
      }
      expect(replayThumbnail("shared", 8000).counters.pricing.rejected).toBe(62);
      expect(replayThumbnail("per-dependency", 8000).counters.pricing.rejected).toBe(0);
    });
  });

  it("holds calls in line for maxWaitDuration before rejecting them", () => {
    const simulation = new BulkheadSimulation({
      ...base,
      isolation: "per-dependency",
      perDependency: {
        inventory: { maxConcurrentCalls: 10, maxWaitDurationMs: 200 },
        pricing: { maxConcurrentCalls: 10, maxWaitDurationMs: 200 },
      },
    });
    simulation.advance(3000, INVENTORY_SLOW);
    const inventory = simulation.poolViews.find((pool) => pool.name === "inventory");
    expect(inventory?.running).toHaveLength(10);
    expect(inventory?.waiting).toHaveLength(4);
    expect(simulation.counters.inventory).toEqual({ success: 0, timeout: 10, rejected: 37 });
    expect(simulation.counters.pricing.rejected).toBe(0);
  });

  it("makes healthy calls wait behind slow ones when a shared pool lets calls wait", () => {
    const simulation = new BulkheadSimulation({
      ...base,
      shared: { maxConcurrentCalls: 20, maxWaitDurationMs: 500 },
    });
    simulation.advance(3000, INVENTORY_SLOW);
    expect(simulation.poolViews[0]?.waiting).toHaveLength(20);
    expect(simulation.counters.pricing).toEqual({ success: 38, timeout: 0, rejected: 11 });
  });
});
