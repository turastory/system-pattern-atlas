import { describe, expect, it } from "vitest";

import {
  BackoffSimulation,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/exponential-backoff/simulation";

const params: SimulationParams = THUMBNAIL_SCENARIO.params;

function withPolicy(policy: Partial<SimulationParams["policy"]>): SimulationParams {
  return { ...params, policy: { ...params.policy, ...policy } };
}

/** Healthy for 1 s, down for `downMs`, then healthy for `afterMs`. */
function outage(p: SimulationParams, downMs: number, afterMs: number) {
  const simulation = new BackoffSimulation(p);
  simulation.advance(1000);
  simulation.advance(downMs, true);
  const attemptsWhileDown = simulation.counters.attemptsWhileDown;
  simulation.advance(afterMs);
  return { simulation, attemptsWhileDown };
}

describe("exponential backoff simulation", () => {
  it("exposes the delay curve from service-config.json", () => {
    expect(new BackoffSimulation(params).curve).toEqual([100, 200, 400, 500]);
  });

  it("makes one attempt per call while the service is healthy", () => {
    const simulation = new BackoffSimulation(params);
    simulation.advance(5000);
    expect(simulation.counters.attempts).toBe(simulation.counters.succeeded);
    expect(simulation.counters).toMatchObject({ failed: 0, attemptsWhileDown: 0 });
    expect(simulation.waiting).toBe(0);
  });

  it("spaces each client's retries along the curve, within gRPC's jitter", () => {
    const simulation = new BackoffSimulation(params);
    simulation.advance(1000);
    simulation.advance(1200, true);
    const retries = simulation.recentAttempts.filter((a) => a.delayBeforeMs !== null);
    expect(retries.length).toBeGreaterThan(0);
    for (const retry of retries) {
      const cap = simulation.curve[retry.attempt - 2] ?? Infinity;
      expect(retry.delayBeforeMs).toBeGreaterThanOrEqual(cap * 0.8);
      expect(retry.delayBeforeMs).toBeLessThan(cap * 1.2);
    }
  });

  it("sends fewer attempts into an outage than a fixed wait of initialBackoff", () => {
    const exponential = outage(params, 1200, 2800);
    const fixed = outage(withPolicy({ backoffMultiplier: 1 }), 1200, 2800);
    expect(exponential.attemptsWhileDown).toBe(32);
    expect(fixed.attemptsWhileDown).toBe(52);
    // With the same 5 attempts, the fixed wait gives up before the outage ends.
    expect(exponential.simulation.counters.failed).toBe(0);
    expect(fixed.simulation.counters.failed).toBe(8);
  });

  it("keeps clients waiting long after recovery when maxBackoff is effectively unset", () => {
    const capped = outage(withPolicy({ maxAttempts: 10 }), 10_000, 10_000);
    const uncapped = outage(withPolicy({ maxAttempts: 10, maxBackoffMs: 100_000 }), 10_000, 10_000);
    expect(uncapped.attemptsWhileDown).toBe(56);
    expect(capped.attemptsWhileDown).toBe(196);
    expect(Math.max(...capped.simulation.recoveryWaitsMs)).toBeLessThanOrEqual(600);
    expect(Math.max(...uncapped.simulation.recoveryWaitsMs)).toBe(3940);
  });

  it("replays the same thumbnail run every time", () => {
    const first = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    const second = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    expect(first.counters).toEqual(second.counters);
    expect(first.counters).toEqual({
      calls: 72,
      succeeded: 71,
      failed: 0,
      attempts: 103,
      attemptsWhileDown: 32,
    });
    expect(first.recoveredAt).toBe(2210);
    expect(Math.max(...first.recoveryWaitsMs)).toBe(370);
  });

  it("shows clients on their fourth attempt at the reduced-motion still frame", () => {
    const still = replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs);
    expect(still.clients.filter((client) => client.attempt === 4).length).toBeGreaterThanOrEqual(6);
    expect(still.waiting).toBeGreaterThanOrEqual(6);
  });
});
