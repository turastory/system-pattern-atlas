import { describe, expect, it } from "vitest";

import {
  GracefulDegradationSimulation,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type Degradation,
  type Fault,
  type SimulationParams,
} from "@/entities/pattern/catalog/graceful-degradation/simulation";

const base: SimulationParams = THUMBNAIL_SCENARIO.base;

/** Healthy for 2 s, then `fault` for 3 s. */
function runWithFault(params: SimulationParams, fault: Fault) {
  const simulation = new GracefulDegradationSimulation(params);
  simulation.advance(2000);
  simulation.advance(3000, fault);
  return simulation;
}

/** Latencies of the pages that started during the slowdown and have finished. */
function slowdownLatencies(degradation: Degradation, ms: number): number[] {
  return replayThumbnail(degradation, ms)
    .recent.filter((page) => page.startedAt >= 2050)
    .map((page) => page.endedAt - page.startedAt);
}

describe("graceful degradation simulation", () => {
  it("builds full pages when healthy, serving reviews from the cache most of the time", () => {
    const simulation = new GracefulDegradationSimulation({ ...base, degradation: "on" });
    simulation.advance(10_000);
    expect(simulation.pages).toEqual({ full: 99, degraded: 0, failed: 0 });
    expect(simulation.calls).toEqual({ product: 101, reviews: 10, recommendations: 101 });
    expect(simulation.sources.reviews).toMatchObject({ fresh: 9, cached: 90 });
  });

  describe("thumbnail: recommendations slow from 2 s to 5.5 s", () => {
    it("without degradation, every page waits for recommendations and fails at the 2 s timeout", () => {
      const simulation = replayThumbnail("off", 5500);
      expect(simulation.pages).toEqual({ full: 21, degraded: 0, failed: 15 });
      expect(simulation.openCalls.recommendations).toBe(20);
      expect(new Set(slowdownLatencies("off", 5500))).toEqual(new Set([2000]));
    });

    it("with degradation, pages answer by the 300 ms timeout with static recommendations", () => {
      const simulation = replayThumbnail("on", 5500);
      expect(simulation.pages).toEqual({ full: 21, degraded: 32, failed: 0 });
      expect(simulation.sources.recommendations).toMatchObject({ fresh: 21, static: 32 });
      expect(simulation.sources.product).toMatchObject({ fresh: 53, failed: 0 });
      expect(Math.max(...slowdownLatencies("on", 5500))).toBe(300);
    });

    it("returns to full pages once recommendations answers again", () => {
      const off = replayThumbnail("off", 8000);
      const on = replayThumbnail("on", 8000);
      expect(off.pages).toEqual({ full: 44, degraded: 0, failed: 35 });
      expect(on.pages).toEqual({ full: 44, degraded: 35, failed: 0 });
      expect(on.recent.at(-1)?.status).toBe("full");
    });
  });

  it("serves the stale reviews copy when reviews fails, where the page without degradation fails", () => {
    const on = runWithFault({ ...base, degradation: "on" }, { reviews: "error" });
    expect(on.pages).toEqual({ full: 22, degraded: 27, failed: 0 });
    expect(on.sources.reviews).toMatchObject({ stale: 27, failed: 0 });
    const off = runWithFault(base, { reviews: "error" });
    expect(off.pages).toEqual({ full: 21, degraded: 0, failed: 29 });
  });

  it("can't save the page when the essential part fails", () => {
    for (const degradation of ["off", "on"] as const) {
      const simulation = runWithFault({ ...base, degradation }, { product: "error" });
      expect(simulation.pages).toEqual({ full: 21, degraded: 0, failed: 29 });
    }
  });

  it("stops calling recommendations when its kill switch is on, so pages don't wait for it", () => {
    const simulation = runWithFault(
      { ...base, degradation: "on", killSwitch: ["recommendations"] },
      { recommendations: "slow" },
    );
    expect(simulation.calls.recommendations).toBe(0);
    expect(simulation.pages).toEqual({ full: 0, degraded: 50, failed: 0 });
    expect(simulation.meanLatencyMs).toBe(82);
  });
});
