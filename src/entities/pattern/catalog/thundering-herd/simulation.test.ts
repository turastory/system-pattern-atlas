import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  ELAPSE_MS,
  THUMBNAIL_SCENARIO,
  ThunderingHerdSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/thundering-herd/simulation";

function run(change: Partial<SimulationParams>, seed = 1) {
  const simulation = new ThunderingHerdSimulation({ ...DEFAULT_PARAMS, ...change }, seed);
  simulation.runToEnd();
  return simulation;
}

describe("thundering herd simulation", () => {
  it("keeps every host idle until the calendar time", () => {
    const simulation = new ThunderingHerdSimulation({ ...DEFAULT_PARAMS, randomizedDelaySec: 10 });
    simulation.advance(ELAPSE_MS);
    expect(simulation.hosts.every((host) => host.state === "idle")).toBe(true);
    expect(simulation.ticks.every((tick) => tick.arrived === 0)).toBe(true);
    simulation.step();
    expect(simulation.elapsed).toBe(true);
    expect(simulation.hosts.some((host) => host.state === "delayed")).toBe(true);
  });

  it("without RandomizedDelaySec sends all 200 calls in one tick and rejects 160", () => {
    const simulation = run({ randomizedDelaySec: 0 });
    expect(simulation.ticks.find((tick) => tick.arrived > 0)).toEqual({
      at: ELAPSE_MS,
      arrived: 200,
      served: 2,
      rejected: 160,
      queued: 38,
    });
    expect(simulation.totals()).toEqual({
      sent: 200,
      served: 40,
      rejected: 160,
      peakPerSecond: 200,
      maxLatencyMs: 2000,
      doneAt: 3000,
    });
  });

  it("with RandomizedDelaySec=10 serves the same 200 calls without a rejection", () => {
    expect(run({ randomizedDelaySec: 10 }).totals()).toEqual({
      sent: 200,
      served: 200,
      rejected: 0,
      peakPerSecond: 26,
      maxLatencyMs: 1038,
      doneAt: 11_300,
    });
  });

  it("rejects fewer calls the wider the spread, and the job finishes later", () => {
    const rejected = [0, 5, 10, 20].map((sec) => run({ randomizedDelaySec: sec }).totals());
    expect(rejected.map((totals) => totals.rejected)).toEqual([160, 62, 0, 0]);
    expect(rejected.map((totals) => totals.doneAt)).toEqual([3000, 7900, 11_300, 21_000]);
  });

  it("never sends more or fewer calls than there are hosts", () => {
    for (const sec of [0, 3, 30]) {
      const totals = run({ randomizedDelaySec: sec }).totals();
      expect(totals.sent).toBe(DEFAULT_PARAMS.hosts);
      expect(totals.served + totals.rejected).toBe(DEFAULT_PARAMS.hosts);
    }
  });

  it("gives the same delays for any seed with FixedRandomDelay", () => {
    const params = { randomizedDelaySec: 10, fixedRandomDelay: true };
    const delays = (seed: number) =>
      new ThunderingHerdSimulation({ ...DEFAULT_PARAMS, ...params }, seed).hosts.map(
        (host) => host.sendAt,
      );
    expect(delays(2)).toEqual(delays(1));
    expect(
      new ThunderingHerdSimulation({ ...DEFAULT_PARAMS, randomizedDelaySec: 10 }, 2).hosts.map(
        (host) => host.sendAt,
      ),
    ).not.toEqual(delays(1));
  });

  it("replays the thumbnail: the herd mostly fails, the spread herd all succeeds", () => {
    const [herd, spread] = THUMBNAIL_SCENARIO.runs.map((params) => {
      const simulation = new ThunderingHerdSimulation(params);
      simulation.runToEnd();
      return simulation.totals();
    });
    expect(herd).toMatchObject({ sent: 60, served: 10, rejected: 50, peakPerSecond: 60 });
    expect(spread).toMatchObject({ sent: 60, served: 60, rejected: 0, peakPerSecond: 10 });
    expect(spread!.doneAt).toBeLessThan(THUMBNAIL_SCENARIO.stillAtMs);
  });
});
