import { describe, expect, it } from "vitest";

import {
  CACHE_PARAMS,
  MetastableFailureSimulation,
  replayThumbnail,
  RETRY_PARAMS,
  SIM_CODEL,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/metastable-failure/simulation";
import { ENVOY_RETRY_BUDGET_DEFAULTS } from "@/snippets/metastable-failure/overload";

type Step = { at: number; run: (simulation: MetastableFailureSimulation) => void };

/** At 2 s: a 2 s database outage (retry case) or a cache flush (cache case); then `steps`. */
function run(params: SimulationParams, untilMs: number, steps: Step[] = []) {
  const simulation = new MetastableFailureSimulation(params);
  const trigger: Step = {
    at: 2000,
    run: (target) =>
      params.sustainingEffect === "cache"
        ? target.flushCache()
        : target.startTrigger("capacity", 0, 2000),
  };
  for (const step of [trigger, ...steps]) {
    simulation.advance(step.at - simulation.now);
    step.run(simulation);
  }
  simulation.advance(untilMs - simulation.now);
  return simulation;
}

/** The first half second after `simulation.now` at which the phase is "recovered", or null. */
function recoveredAt(simulation: MetastableFailureSimulation, untilMs = 60_000): number | null {
  while (simulation.now < untilMs) {
    simulation.advance(500);
    if (simulation.phase() === "recovered") return simulation.now;
  }
  return null;
}

describe("metastable failure simulation, retry case", () => {
  it("is healthy but vulnerable before the trigger", () => {
    const simulation = replayThumbnail(1900);
    expect(simulation.phase()).toBe("vulnerable");
    expect(simulation.hiddenCapacity()).toBe(150);
    expect(simulation.rates()).toEqual({ goodput: 280, queries: 280, served: 280, wasted: 0 });
  });

  it("thumbnail still frame: load and capacity are back, goodput is zero", () => {
    const simulation = replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs);
    expect(simulation.phase()).toBe("metastable");
    expect(simulation.organicLoad).toBe(280);
    expect(simulation.capacityNow).toBe(300);
    expect(simulation.rates()).toEqual({ goodput: 0, queries: 470, served: 0, wasted: 300 });
    // Every query the database serves waited 1.8 s, past its caller's 1 s timeout.
    expect(simulation.headDelayMs).toBe(1800);
    const sum = simulation.totals(5000, 8000);
    expect(sum.succeeded).toBe(0);
    expect(sum.retries).toBe(762);
  });

  it("thumbnail: a short load cut breaks the loop, then the same 280/s is served", () => {
    expect(replayThumbnail(14_000).phase()).toBe("metastable");
    const after = replayThumbnail(16_000);
    expect(after.phase()).toBe("recovered");
    expect(after.organicLoad).toBe(280);
    expect(replayThumbnail(20_000).rates().goodput).toBe(280);
  });

  it("recovers on its own below the hidden capacity, never above it", () => {
    expect(recoveredAt(run({ ...RETRY_PARAMS, loadPerSecond: 100 }, 4000))).toBe(6000);
    expect(recoveredAt(run({ ...RETRY_PARAMS, loadPerSecond: 140 }, 4000))).toBe(11_000);
    expect(recoveredAt(run(RETRY_PARAMS, 4000))).toBeNull();
  });

  it("a load spike traps it the same way as an outage", () => {
    const simulation = new MetastableFailureSimulation(RETRY_PARAMS);
    simulation.advance(2000);
    simulation.startTrigger("load", 1.5, 3000);
    simulation.advance(10_000);
    expect(simulation.organicLoad).toBe(280);
    expect(simulation.phase()).toBe("metastable");
  });

  it("breaks out when the database restarts or retries stop", () => {
    const restart: Step = { at: 10_000, run: (simulation) => simulation.restart() };
    expect(recoveredAt(run(RETRY_PARAMS, 10_000, [restart]))).toBe(11_000);
    const noRetries: Step = {
      at: 10_000,
      run: (simulation) => simulation.update({ numRetries: 0 }),
    };
    // Without retries the backlog drains at only 20/s (300 - 280).
    expect(recoveredAt(run(RETRY_PARAMS, 10_000, [noRetries]))).toBe(27_000);
  });

  it("Codel on the database queue gets out by itself", () => {
    expect(recoveredAt(run({ ...RETRY_PARAMS, codel: SIM_CODEL }, 4000))).toBe(6000);
  });

  it("Envoy's default retry budget is not enough at 280 of 300", () => {
    const simulation = run({ ...RETRY_PARAMS, retryBudget: ENVOY_RETRY_BUDGET_DEFAULTS }, 4000);
    expect(recoveredAt(simulation)).toBeNull();
    expect(simulation.totals().budgetRefused).toBeGreaterThan(0);
  });

  it("replays the same run", () => {
    expect(replayThumbnail(12_000).totals()).toEqual(replayThumbnail(12_000).totals());
  });
});

describe("metastable failure simulation, cache case", () => {
  it("carries 2000/s on a 300/s database while the cache is full", () => {
    const simulation = new MetastableFailureSimulation(CACHE_PARAMS);
    simulation.advance(5000);
    expect(simulation.phase()).toBe("vulnerable");
    expect(simulation.rates()).toEqual({ goodput: 2000, queries: 195, served: 195, wasted: 0 });
  });

  it("a look-aside cache stays a quarter full after a flush: answers arrive too late to fill it", () => {
    const simulation = run(CACHE_PARAMS, 10_000);
    expect(simulation.phase()).toBe("metastable");
    expect(simulation.cacheFill).toBe(0.264);
    expect(simulation.rates().served).toBe(0);
    expect(recoveredAt(simulation)).toBeNull();
  });

  it("restarting the database does not help the look-aside cache", () => {
    const restart: Step = { at: 8000, run: (simulation) => simulation.restart() };
    expect(recoveredAt(run(CACHE_PARAMS, 8000, [restart]))).toBeNull();
  });

  it("a read-through cache fills from late answers too and recovers by itself", () => {
    const simulation = run({ ...CACHE_PARAMS, cacheMode: "read-through" }, 4000);
    expect(recoveredAt(simulation)).toBe(14_000);
    expect(simulation.cacheFill).toBe(1);
  });
});
