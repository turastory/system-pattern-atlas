import { describe, expect, it } from "vitest";

import {
  CircuitBreakerSimulation,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/circuit-breaker/simulation";

const params = {
  config: {
    failureRateThreshold: 50,
    slidingWindowSize: 10,
    minimumNumberOfCalls: 10,
    waitDurationInOpenStateMs: 5000,
    permittedNumberOfCallsInHalfOpenState: 3,
  },
  callsPerSecond: 5,
};

describe("circuit breaker simulation", () => {
  it("opens after the window fills with failures and rejects calls until the wait ends", () => {
    const simulation = new CircuitBreakerSimulation(params);
    simulation.advance(1999, 1); // calls at 0, 200, ..., 1800 ms: ten failures
    expect(simulation.breaker.getState()).toBe("OPEN");
    expect(simulation.transitions).toEqual([{ at: 1800, to: "OPEN" }]);
    simulation.advance(5000, 0);
    // The first call at or after 1800 + 5000 ms is a trial call.
    expect(simulation.transitions[1]).toEqual({ at: 6800, to: "HALF_OPEN" });
    const rejected = simulation.calls.filter((call) => call.outcome === "rejected");
    expect(rejected.length).toBeGreaterThan(0);
  });

  it("closes after successful trial calls", () => {
    const simulation = new CircuitBreakerSimulation(params);
    simulation.advance(1999, 1);
    simulation.advance(6000, 0);
    expect(simulation.transitions.map((item) => item.to)).toEqual(["OPEN", "HALF_OPEN", "CLOSED"]);
    expect(simulation.transitions[2]?.at).toBe(7200); // third trial at 6800 + 2 * 200 ms
  });

  it("replays the same thumbnail run every time", () => {
    const first = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    const second = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    expect(first.transitions).toEqual(second.transitions);
    // Outage from 2 s: the window fills with failures, trials during the outage fail,
    // and the first trials after recovery close the breaker.
    expect(first.transitions).toEqual([
      { at: 2750, to: "OPEN" },
      { at: 4250, to: "HALF_OPEN" },
      { at: 4500, to: "OPEN" },
      { at: 6000, to: "HALF_OPEN" },
      { at: 6250, to: "CLOSED" },
    ]);
  });

  it("shows the breaker open at the reduced-motion still frame", () => {
    expect(replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs).breaker.getState()).toBe("OPEN");
  });

  it("marks trial calls, the rate that opened the breaker and the state of each second", () => {
    const simulation = new CircuitBreakerSimulation(params);
    simulation.advance(1999, 1);
    expect(simulation.tripRate).toBe(100);
    expect(simulation.openedAt()).toBe(1800);
    expect(simulation.buckets[1]?.state).toBe("OPEN");
    simulation.advance(5000, 0); // the trial at 6800 ms
    expect(simulation.calls.filter((call) => call.trial).map((call) => call.at)).toEqual([6800]);
    expect(simulation.trialsSent()).toBe(1);
    expect(simulation.buckets[6]?.state).toBe("HALF_OPEN");
  });
});
