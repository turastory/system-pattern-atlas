import { describe, expect, it } from "vitest";

import {
  HEALTHY,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  TimeoutSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/timeout/simulation";

const params: SimulationParams = THUMBNAIL_SCENARIO.params;
const HANG = { hangRate: 1, connectFailRate: 0 };
const UNREACHABLE = { hangRate: 0, connectFailRate: 1 };

function withConfig(config: Partial<SimulationParams["config"]>): SimulationParams {
  return { ...params, config: { ...params.config, ...config } };
}

describe("timeout simulation", () => {
  it("answers every request when healthy, with per_try_timeout above the observed p99.9", () => {
    const simulation = new TimeoutSimulation(params);
    simulation.advance(60_000, HEALTHY);
    expect(simulation.counters).toEqual({
      success: 600,
      "connect-failure": 0,
      "per-try-timeout": 0,
      timeout: 0,
      rejected: 0,
      retries: 0,
    });
    expect(simulation.latencyPercentile(50)).toBe(60);
    expect(simulation.latencyPercentile(99.9)).toBe(239);
    expect(simulation.latencyPercentile(99.9)).toBeLessThan(params.config.perTryTimeoutMs);
  });

  it("cuts hanging requests at the route timeout after two per-try timeouts", () => {
    const simulation = new TimeoutSimulation(params);
    simulation.advance(3000, HANG);
    const done = simulation.recent.filter((item) => item.outcome !== "rejected");
    expect(done.length).toBeGreaterThan(0);
    for (const item of done) {
      expect(item).toMatchObject({ outcome: "timeout", status: 504, attempts: 3 });
      expect(item.endedAt - item.startedAt).toBe(800);
    }
    expect(simulation.counters.rejected).toBe(0);
    expect(simulation.peakBusy).toBe(8);
  });

  it("returns 504 after num_retries per-try timeouts when the route timeout leaves room", () => {
    const simulation = new TimeoutSimulation(withConfig({ timeoutMs: 2000 }));
    simulation.advance(1000, HANG);
    expect(simulation.recent[0]).toMatchObject({
      outcome: "per-try-timeout",
      status: 504,
      attempts: 3,
    });
  });

  it("returns 503 when connections never complete", () => {
    const simulation = new TimeoutSimulation(withConfig({ timeoutMs: 0 }));
    simulation.advance(1500, UNREACHABLE);
    const first = simulation.recent[0];
    expect(first).toMatchObject({ outcome: "connect-failure", status: 503, attempts: 3 });
    // Three connect timeouts of 250 ms plus two backoffs below 25 ms and 50 ms.
    expect((first?.endedAt ?? 0) - (first?.startedAt ?? 0)).toBeGreaterThanOrEqual(750);
    expect((first?.endedAt ?? 0) - (first?.startedAt ?? 0)).toBeLessThan(825);
  });

  it("fills every worker and rejects new requests when nothing has a timeout", () => {
    const simulation = new TimeoutSimulation(withConfig({ timeoutMs: 0, perTryTimeoutMs: 0 }));
    simulation.advance(2000, HEALTHY);
    simulation.advance(3000, HANG);
    expect(simulation.busyWorkers).toBe(params.workers);
    expect(simulation.counters.rejected).toBe(20);
    expect(simulation.inFlight.every((item) => item.request.phase === "waiting")).toBe(true);
  });

  it("ignores a per_try_timeout that is not shorter than the route timeout", () => {
    const simulation = new TimeoutSimulation(withConfig({ perTryTimeoutMs: 800 }));
    simulation.advance(1000, HANG);
    expect(simulation.recent[0]).toMatchObject({ outcome: "timeout", attempts: 1 });
  });

  it("replays the same thumbnail run every time", () => {
    const first = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    const second = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    expect(first.counters).toEqual(second.counters);
    expect(first.counters).toEqual({
      success: 52,
      "connect-failure": 0,
      "per-try-timeout": 0,
      timeout: 28,
      rejected: 0,
      retries: 66,
    });
    expect(first.peakBusy).toBe(8);
  });

  it("shows attempts timing out and retrying at the reduced-motion still frame", () => {
    const still = replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs);
    const attempts = still.inFlight.map((item) => item.request.attempt.number);
    expect(attempts).toContain(2);
    expect(attempts).toContain(3);
    expect(still.recent.at(-1)).toMatchObject({ outcome: "timeout", status: 504 });
  });
});
