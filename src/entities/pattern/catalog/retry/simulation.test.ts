import { describe, expect, it } from "vitest";

import {
  HEALTHY,
  replayThumbnail,
  RetrySimulation,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry/simulation";

const params: SimulationParams = THUMBNAIL_SCENARIO.params;
const HALF_503 = { unavailableRate: 0.5, timeoutRate: 0 };
const DOWN = { unavailableRate: 1, timeoutRate: 0 };
const SLOW = { unavailableRate: 0, timeoutRate: 0.3 };
const BREAKER = {
  failureRateThreshold: 50,
  slidingWindowSize: 20,
  minimumNumberOfCalls: 10,
  waitDurationInOpenStateMs: 10_000,
  permittedNumberOfCallsInHalfOpenState: 3,
};

describe("retry simulation", () => {
  it("sends one attempt per request when healthy", () => {
    const simulation = new RetrySimulation(params);
    simulation.advance(10_000, HEALTHY);
    expect(simulation.counters).toMatchObject({ requests: 100, success: 100, retries: 0 });
    expect(simulation.attemptsPerRequest).toBe(1);
  });

  it("turns most transient 503s into successes at the cost of extra attempts", () => {
    const simulation = new RetrySimulation(params);
    simulation.advance(30_000, HALF_503);
    // With 3 attempts each failing half the time, about 1 - 0.5^3 = 87.5% succeed and the
    // service sees about 1 + 0.5 + 0.25 = 1.75 attempts per request.
    expect(simulation.counters).toMatchObject({
      requests: 300,
      success: 270,
      failed: 28,
      attempts: 530,
    });
    expect(simulation.counters.stops["attempts-exhausted"]).toBe(28);
    expect(simulation.attemptsPerRequest).toBeCloseTo(1.77, 2);
  });

  it("does not resend a POST whose attempt timed out", () => {
    const simulation = new RetrySimulation({ ...params, postShare: 0.5 });
    simulation.advance(5000, SLOW);
    expect(simulation.counters.duplicates).toBe(0);
    expect(simulation.counters.stops["not-idempotent"]).toBe(10);
    expect(
      simulation.recent.every(
        (item) => item.method === "GET" || item.result !== "success" || item.attempts === 1,
      ),
    ).toBe(true);
  });

  it("applies POSTs twice when they are retried as if idempotent", () => {
    const simulation = new RetrySimulation({ ...params, postShare: 0.5, retryPosts: true });
    simulation.advance(5000, SLOW);
    expect(simulation.counters.duplicates).toBe(7);
    expect(simulation.counters.stops["not-idempotent"]).toBe(0);
  });

  it("ends a call at the total timeout even with attempts left", () => {
    const simulation = new RetrySimulation({
      ...params,
      config: { maxAttempts: 5, waitDurationMs: 100, timeoutMs: 1000 },
    });
    simulation.advance(3000, { unavailableRate: 0, timeoutRate: 1 });
    // Each attempt waits the 300 ms per-try timeout plus 100 ms, so only 3 of 5 fit in 1 s.
    expect(simulation.recent[0]).toMatchObject({ result: "budget-exhausted", attempts: 3 });
    expect(simulation.recent[0]?.endedAt).toBe(1010);
  });

  it("stops sending attempts once an open circuit breaker rejects them", () => {
    const withBreaker = new RetrySimulation({ ...params, breaker: BREAKER });
    withBreaker.advance(2000, HEALTHY);
    withBreaker.advance(5000, DOWN);
    const without = new RetrySimulation(params);
    without.advance(2000, HEALTHY);
    without.advance(5000, DOWN);
    expect(withBreaker.breaker?.getState()).toBe("OPEN");
    expect(withBreaker.counters).toMatchObject({ attempts: 31, rejectedByBreaker: 48 });
    expect(withBreaker.counters.stops["breaker-open"]).toBe(48);
    expect(without.counters.attempts).toBe(167);
  });

  it("replays the same thumbnail run every time", () => {
    const first = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    const second = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    expect(first.counters).toEqual(second.counters);
    expect(first.counters).toMatchObject({
      requests: 80,
      success: 77,
      failed: 3,
      attempts: 106,
      retries: 26,
    });
  });

  it("shows a retry waiting at the reduced-motion still frame", () => {
    const still = replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs);
    expect(still.inFlight.some((item) => item.phase === "wait" && item.attempt >= 1)).toBe(true);
    expect(still.recent.some((item) => item.result === "success" && item.attempts > 1)).toBe(true);
  });
});
