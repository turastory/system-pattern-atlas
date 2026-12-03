import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  HedgedRequestsSimulation,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/hedged-requests/simulation";

describe("hedged requests simulation", () => {
  it("answers a healthy read in two hops plus its work, with no copy", () => {
    const sim = replay({ ...BASE_PARAMS, pauses: [] }, 400);
    const [first] = sim.finished();
    expect(first?.read.copies).toBe(1);
    expect(first?.latencyMs).toBeGreaterThanOrEqual(
      2 * BASE_PARAMS.hopMs + BASE_PARAMS.serviceMinMs,
    );
    expect(first?.latencyMs).toBeLessThanOrEqual(
      2 * BASE_PARAMS.hopMs + BASE_PARAMS.serviceMaxMs + 20,
    );
  });

  it("sends reads to the replicas in turn and a hedge to the next one", () => {
    const sim = replay(BASE_PARAMS, 2800);
    expect(
      sim.copies
        .filter((copy) => copy.attempt === 1)
        .slice(0, 3)
        .map((c) => c.replica),
    ).toEqual(["A", "B", "C"]);
    for (const hedge of sim.copies.filter((copy) => copy.attempt === 2)) {
      const first = sim.copies.find((copy) => copy.read === hedge.read && copy.attempt === 1);
      expect(first?.replica).toBe("B");
      expect(hedge.replica).toBe("C");
      expect(hedge.sentAt - (sim.reads[hedge.read]?.startAt ?? 0)).toBe(200);
    }
  });

  it("does no work on a paused replica", () => {
    const sim = new HedgedRequestsSimulation({ ...BASE_PARAMS, hedgingDelayMs: null });
    sim.advance(1500);
    const onB = sim.copies.filter((copy) => copy.replica === "B" && copy.sentAt >= 900);
    expect(onB.length).toBeGreaterThan(0);
    expect(onB.every((copy) => copy.doneAt === null)).toBe(true);
  });

  it("stops sending copies when the budget is empty", () => {
    const sim = replay({ ...BASE_PARAMS, budget: { maxExtraLoad: 0.1, maxBalance: 2 } }, 2800);
    expect(sim.copies.length - sim.reads.length).toBeLessThanOrEqual(2);
    expect(sim.reads.some((read) => read.refused > 0)).toBe(true);
  });

  it("replays the same thumbnail run every time", () => {
    const first = replay(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.runMs);
    const second = replay(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.runMs);
    expect(first.finished().map((item) => item.latencyMs)).toEqual(
      second.finished().map((item) => item.latencyMs),
    );
    expect(first.maxLatency()).toBe(370);
  });

  it("shows B paused and a hedge on its way at the reduced-motion still frame", () => {
    const sim = replay(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.stillAtMs);
    expect(sim.isPaused("B")).toBe(true);
    expect(sim.copies.some((copy) => copy.attempt === 2 && copy.state !== "cancelled")).toBe(true);
  });
});
