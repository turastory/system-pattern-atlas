import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  replay,
  replayThumbnail,
  RetryBudgetSimulation,
  THUMBNAIL_SCENARIO,
  TICK_MS,
  type BudgetKind,
} from "@/entities/pattern/catalog/retry-budget/simulation";

const withBudget = (budget: BudgetKind) => ({ ...DEFAULT_PARAMS, budget });
const outage = (from: number, to: number) => (ms: number) => (ms >= from && ms < to ? 1 : 0);
const partial = (rate: number) => (ms: number) => (ms >= 1000 ? rate : 0);
const round = (value: number) => Math.round(value * 1000) / 1000;

describe("retry budget simulation", () => {
  it("lets every call through once while the backend is healthy", () => {
    for (const budget of ["none", "grpc", "ratio"] as const) {
      const simulation = replay(withBudget(budget), () => 0, 5000);
      expect(simulation.counters).toMatchObject({
        calls: 500,
        attempts: 500,
        retriesAllowed: 0,
        callsSucceeded: 500,
      });
    }
    expect(replay(withBudget("grpc"), () => 0, 5000).level).toEqual({
      value: 100,
      max: 100,
      threshold: 50,
    });
  });

  it("caps attempts per call during an outage, by how much depends on the budget", () => {
    const amplification = (budget: BudgetKind, from: number) =>
      round(replay(withBudget(budget), outage(1000, 4000), 6000).amplification(from, 4000));
    // Whole outage, then from 0.5 s in (after the gRPC tokens are spent).
    expect([amplification("none", 1000), amplification("none", 1500)]).toEqual([2.9, 3]);
    expect([amplification("grpc", 1000), amplification("grpc", 1500)]).toEqual([1.13, 1]);
    expect([amplification("ratio", 1000), amplification("ratio", 1500)]).toEqual([1.593, 1.432]);
  });

  it("gRPC throttling also drops retries that would have succeeded under partial failure", () => {
    const success = (budget: BudgetKind, rate: number) =>
      round(replay(withBudget(budget), partial(rate), 31_000).successRate(11_000, 31_000));
    expect([success("none", 0.2), success("grpc", 0.2), success("ratio", 0.2)]).toEqual([
      0.991, 0.799, 0.991,
    ]);
    expect([success("none", 0.3), success("grpc", 0.3), success("ratio", 0.3)]).toEqual([
      0.974, 0.704, 0.906,
    ]);
    // Below about 1 failure in 11 attempts the gRPC tokens hold and nothing is suppressed.
    const low = replay(withBudget("grpc"), partial(0.05), 31_000);
    expect(low.totals(11_000, 31_000).retriesSuppressed).toBe(0);
  });

  it("caps the ratio budget at about percentCanRetry of calls plus the reserve", () => {
    const simulation = replay(withBudget("ratio"), partial(1), 31_000);
    const steady = simulation.totals(11_000, 31_000);
    // 20% of 100 calls/s plus 10 retries/s, over 20 s.
    expect(steady.retriesAllowed).toBe(600);
    expect(round(simulation.amplification(11_000, 31_000))).toBe(1.3);
  });

  it("replays the same thumbnail run every time", () => {
    const first = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    const second = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    expect(first.counters).toEqual(second.counters);
    expect(first.counters).toEqual({
      calls: 1000,
      attempts: 1039,
      retriesAllowed: 39,
      retriesSuppressed: 181,
      callsSucceeded: 800,
      callsFailed: 200,
    });
    expect(round(first.amplification(1000, 3000))).toBe(1.195);
  });

  it("drains the tokens in the outage and refills them slowly after it", () => {
    const simulation = new RetryBudgetSimulation(THUMBNAIL_SCENARIO.params);
    const tokensAt: Record<number, number> = {};
    while (simulation.now < THUMBNAIL_SCENARIO.periodMs) {
      simulation.failureRate = THUMBNAIL_SCENARIO.failureRateAt(simulation.now);
      simulation.advance(TICK_MS);
      tokensAt[simulation.now] = round(simulation.level?.value ?? Number.NaN);
    }
    expect(tokensAt[1000]).toBe(100);
    expect(tokensAt[1300]).toBe(40); // below half: retries suppressed
    expect(tokensAt[1700]).toBe(0);
    expect(tokensAt[3000]).toBe(0);
    // 100 successes/s add 10 tokens/s; a retry needs tokens above 51 (one taken, then > 50).
    const resumeAt = Object.entries(tokensAt).find(([ms, t]) => Number(ms) > 3000 && t > 51);
    expect(resumeAt?.[0]).toBe("8200");
  });

  it("shows the bar empty and retries suppressed at the reduced-motion still frame", () => {
    const still = replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs);
    expect(still.level?.value).toBe(0);
    expect(still.counters.retriesSuppressed).toBeGreaterThan(50);
    expect(still.retriesWaiting).toBe(0);
  });
});
