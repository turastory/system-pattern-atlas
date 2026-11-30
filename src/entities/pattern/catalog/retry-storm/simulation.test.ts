import { describe, expect, it } from "vitest";

import {
  BUDGET,
  RetryStormSimulation,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry-storm/simulation";

const base: SimulationParams = {
  layers: 2,
  maxAttempts: 3,
  retryAt: "every",
  backoff: false,
  budget: false,
  usersPerSecond: 50,
  capacityPerSecond: 100,
};

/** Healthy for 5 s, a 3 s outage, then 40 s at full capacity again. */
function runOutage(change: Partial<SimulationParams>) {
  const simulation = new RetryStormSimulation({ ...base, ...change });
  simulation.advance(5000);
  simulation.startIncident(3000, 0);
  simulation.advance(40_000);
  return simulation;
}

/** Backend attempts caused by a single user request when every attempt fails. */
function attemptsForOneFailingRequest(change: Partial<SimulationParams>) {
  const simulation = new RetryStormSimulation({
    ...base,
    usersPerSecond: 0,
    capacityPerSecond: 0,
    ...change,
  });
  simulation.submit();
  simulation.advance(700_000);
  expect(simulation.usersWaiting).toBe(0);
  return simulation.totals().offered;
}

const SHED_RECOVERED_AT = 53_500; // 8.5 s after load drops to 10/s at 45 s
const BUDGET_RECOVERED_AT = 48_500; // 3.5 s after the budget turns on at 45 s

describe("retry storm simulation", () => {
  it("sends one backend attempt per user request while healthy", () => {
    const simulation = new RetryStormSimulation(base);
    simulation.advance(20_000);
    const totals = simulation.totals();
    expect(totals.users).toBe(1000);
    expect(totals.offered).toBe(1000);
    expect(totals.userFailed).toBe(0);
    expect(simulation.amplification()).toBe(1);
  });

  it.each([
    [1, 2],
    [1, 4],
    [2, 3],
    [3, 3],
    [4, 2],
    [3, 4],
  ])(
    "multiplies attempts to maxAttempts^layers: %i layers, maxAttempts %i",
    (layers, maxAttempts) => {
      const expected = maxAttempts ** layers;
      expect(attemptsForOneFailingRequest({ layers, maxAttempts })).toBe(expected);
      expect(new RetryStormSimulation({ ...base, layers, maxAttempts }).maxAmplification()).toBe(
        expected,
      );
    },
  );

  it("keeps the attempt count with backoff: backoff delays retries, it does not remove them", () => {
    expect(attemptsForOneFailingRequest({ layers: 3, maxAttempts: 3, backoff: true })).toBe(27);
  });

  it("multiplies only once when only the last layer retries", () => {
    expect(attemptsForOneFailingRequest({ layers: 4, maxAttempts: 3, retryAt: "last" })).toBe(3);
  });

  it("stays overloaded after a short outage without a budget, with or without backoff", () => {
    for (const backoff of [false, true]) {
      const simulation = runOutage({ backoff });
      expect(simulation.recoveredAt(), `backoff ${backoff}`).toBeNull();
      // The last 10 s, long after the outage ended: offered load is still above capacity.
      const late = simulation.totals(35_000);
      expect(late.offered).toBeGreaterThan(late.capacity * 3);
      expect(late.wasted).toBeGreaterThan(0);
    }
  });

  it("recovers after the same outage when even the fully amplified load fits", () => {
    // 10 users/s x 9 attempts = 90/s, under the backend's 100/s.
    expect(runOutage({ usersPerSecond: 10 }).recoveredAt()).toBe(8000);
  });

  it("recovers soon after the outage with a retry budget", () => {
    expect(runOutage({ budget: true }).recoveredAt()).toBe(10_500);
    expect(runOutage({ budget: true, backoff: true }).recoveredAt()).toBe(10_500);
    expect(runOutage({ layers: 3, budget: true, usersPerSecond: 80 }).recoveredAt()).toBe(14_000);
  });

  it("leaves the stuck state only after a strong push: less load or a budget", () => {
    const shed = runOutage({});
    shed.update({ usersPerSecond: 10 });
    shed.advance(20_000);
    expect(shed.recoveredAt()).toBe(SHED_RECOVERED_AT);

    const budgeted = runOutage({});
    budgeted.update({ budget: true });
    budgeted.advance(20_000);
    expect(budgeted.recoveredAt()).toBe(BUDGET_RECOVERED_AT);

    const backedOff = runOutage({});
    backedOff.update({ backoff: true });
    backedOff.advance(20_000);
    expect(backedOff.recoveredAt()).toBeNull();
  });

  it("keeps each layer's retries within maxTokens / 2 plus tokenRatio per success", () => {
    const simulation = new RetryStormSimulation({
      ...base,
      layers: 3,
      budget: true,
      usersPerSecond: 80,
    });
    simulation.advance(5000);
    simulation.startIncident(20_000, 0.5);
    simulation.advance(30_000);
    simulation.retriesByLayer.forEach((retries, index) => {
      const successes = simulation.successesByLayer[index] ?? 0;
      expect(retries).toBeLessThanOrEqual(BUDGET.maxTokens / 2 + BUDGET.tokenRatio * successes);
    });
  });

  it("keeps extra backend load under the budget's ratio with one layer", () => {
    const simulation = new RetryStormSimulation({
      ...base,
      layers: 1,
      budget: true,
      usersPerSecond: 80,
    });
    simulation.advance(5000);
    simulation.startIncident(20_000, 0.5);
    simulation.advance(30_000);
    const { offered, users } = simulation.totals();
    const successes = simulation.successesByLayer[0] ?? 0;
    expect(offered - users).toBeLessThanOrEqual(
      BUDGET.maxTokens / 2 + BUDGET.tokenRatio * successes,
    );
    expect((offered - users) / users).toBeLessThan(BUDGET.tokenRatio);
  });

  it("replays the same thumbnail run every time", () => {
    const first = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    const second = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    expect(first.buckets).toEqual(second.buckets);
    // Backend attempts per 0.5 s: 25 while healthy, the outage from 1.5 s to 3.5 s, and the
    // storm that outlasts it.
    expect(first.buckets.map((bucket) => bucket.offered)).toEqual([
      25, 25, 25, 25, 25, 44, 50, 64, 75, 84, 178, 300, 378, 364, 298, 275, 275, 275, 275, 275,
    ]);
    expect(first.recoveredAt()).toBeNull();
  });

  it("shows the storm outlasting the outage at the reduced-motion still frame", () => {
    const still = replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs);
    expect(still.capacityFactorAt(still.now)).toBe(1);
    expect(still.amplification()).toBeGreaterThan(5);
  });
});
