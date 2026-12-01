import { describe, expect, it } from "vitest";

import {
  CascadingFailureSimulation,
  CRASH_QUEUE,
  DEFAULT_PARAMS,
  PROTECTED_PARAMS,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/cascading-failure/simulation";

/** Runs DEFAULT_PARAMS, kills the first replica at 2 s and cuts /search to `to` at `atMs`. */
function recoveryAfterLoadDrop(to: number, atMs: number): number | null {
  const simulation = new CascadingFailureSimulation(DEFAULT_PARAMS);
  simulation.advance(2000);
  simulation.killReplica(0);
  simulation.advance(atMs - 2000);
  simulation.setLoad({ searchPerSecond: to });
  for (let t = atMs; t < 60_000; t += 500) {
    simulation.advance(500);
    if (
      simulation.phase() === "contained" &&
      simulation.successRate("search", simulation.now - 1500, simulation.now) === 1
    )
      return simulation.now;
  }
  return null;
}

describe("cascading failure simulation", () => {
  it("serves everything before the trigger", () => {
    const simulation = replay(1900);
    expect(simulation.phase()).toBe("steady");
    expect(simulation.totals()).toMatchObject({
      searchFailed: 0,
      profileFailed: 0,
      wasted: 0,
      crashes: 0,
    });
    expect(simulation.replicaViews().every((view) => view.state === "healthy")).toBe(true);
  });

  it("thumbnail still frame: the failure has spread past the dead replica and /profile fails", () => {
    const simulation = replay(THUMBNAIL_SCENARIO.stillAtMs);
    expect(simulation.phase()).toBe("spreading");
    expect(simulation.replicaViews().map((view) => [view.state, view.inRotation])).toEqual([
      ["unhealthy", false],
      ["unhealthy", false],
      ["unhealthy", false],
      ["healthy", true],
    ]);
    const last = simulation.replicaViews()[3]!;
    expect(last.queue).toBe(99);
    expect(last.queue).toBeLessThan(CRASH_QUEUE);
    // /profile never calls the backend, but it shares the threads that /search calls hold.
    expect(simulation.successRate("profile", 9000, 10_000)).toBe(0.72);
    expect(simulation.busyThreads).toBe(126);
  });

  it("keeps crash-looping after the dead replica is back, fed by retries of timed-out calls", () => {
    const simulation = replay(24_000);
    expect(simulation.totals().crashes).toBe(4);
    expect(simulation.successRate("search", 20_000, 24_000)).toBeLessThan(0.4);
    const late = simulation.totals(8000, 24_000);
    expect(late.retries).toBe(851);
    expect(late.wasted).toBe(754);
  });

  it("recovers on its own without retries, once the dead replica is back", () => {
    const simulation = replay(24_000, { ...DEFAULT_PARAMS, numRetries: 0 });
    expect(simulation.totals().crashes).toBe(1);
    expect(simulation.phase()).toBe("contained");
    expect(simulation.successRate("search", 22_000, 24_000)).toBe(1);
  });

  it("stays contained below the capacity left after one death", () => {
    const simulation = replay(24_000, { ...DEFAULT_PARAMS, searchPerSecond: 100 });
    expect(simulation.totals()).toMatchObject({ crashes: 1, profileFailed: 0, searchFailed: 5 });
  });

  it("contains it with the Envoy example's guards: only the excess over capacity fails", () => {
    const simulation = replay(24_000, PROTECTED_PARAMS);
    const sum = simulation.totals();
    expect(sum.crashes).toBe(1);
    expect(sum.profileFailed).toBe(0);
    expect(sum.overflow).toBe(140);
    expect(sum.wasted).toBe(0);
    expect(simulation.phase()).toBe("contained");
  });

  it("contains it with max_requests alone: /profile keeps its threads", () => {
    const simulation = replay(24_000, { ...DEFAULT_PARAMS, maxRequests: 40 });
    expect(simulation.totals()).toMatchObject({ crashes: 1, profileFailed: 0, wasted: 0 });
    expect(simulation.phase()).toBe("contained");
  });

  it("contains it with server-side shedding too", () => {
    const simulation = replay(24_000, { ...DEFAULT_PARAMS, shedQueue: 10 });
    expect(simulation.totals()).toMatchObject({ crashes: 1, profileFailed: 0, wasted: 0 });
    expect(simulation.totals().shed).toBe(1146);
  });

  it("panic mode alone stops the crashes but leaves queues full of timed-out work", () => {
    const simulation = replay(24_000, { ...DEFAULT_PARAMS, healthyPanicThreshold: 50 });
    expect(simulation.totals().crashes).toBe(1);
    expect(simulation.successRate("search", 20_000, 24_000)).toBeLessThan(0.6);
    expect(simulation.totals(20_000, 24_000).wasted).toBe(320);
  });

  it("needs a deep load cut to stop the crash loop quickly", () => {
    // 120/s is the capacity of the three replicas left; it still takes over 14 s.
    expect(recoveryAfterLoadDrop(120, 14_000)).toBe(28_500);
    expect(recoveryAfterLoadDrop(60, 14_000)).toBe(19_000);
  });

  it("replays the same run", () => {
    expect(replay(15_000).totals()).toEqual(replay(15_000).totals());
  });
});
