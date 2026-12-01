import { describe, expect, it } from "vitest";

import {
  JITTER_KINDS,
  JitterSimulation,
  POLICY,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type JitterKind,
} from "@/entities/pattern/catalog/jitter/simulation";

function run(kind: JitterKind, seed = 1) {
  return new JitterSimulation({ ...THUMBNAIL_SCENARIO.params, kind }, seed).runToCompletion();
}

/** Bucket starts (ms) that received retries, with how many. */
function retryHistogram(simulation: JitterSimulation): Record<number, number> {
  return Object.fromEntries(
    simulation.buckets.filter((b) => b.retries > 0).map((b) => [b.start, b.retries]),
  );
}

describe("jitter simulation", () => {
  it("sends every first attempt at 0 ms", () => {
    const simulation = new JitterSimulation({ ...THUMBNAIL_SCENARIO.params, kind: "full" });
    simulation.advance(10);
    expect(simulation.counters.attempts).toBe(100);
    expect(simulation.clients.every((client) => client.attempts === 1)).toBe(true);
  });

  it("without jitter, retries arrive only in spikes along the backoff curve", () => {
    const simulation = run("none");
    expect(retryHistogram(simulation)).toEqual({
      100: 90,
      300: 74,
      700: 53,
      1500: 32,
      3100: 10,
      3150: 2,
    });
    expect(simulation.completedAt).toBe(3150);
  });

  it("full jitter spreads the same retries into a low band", () => {
    const simulation = run("full");
    expect(retryHistogram(simulation)).toEqual({
      0: 44,
      50: 37,
      100: 27,
      150: 13,
      200: 10,
      250: 4,
      350: 2,
      400: 2,
    });
  });

  it("pins work, time to finish and the retry peak for each kind", () => {
    const results = Object.fromEntries(
      JITTER_KINDS.map((kind) => {
        const simulation = run(kind);
        return [
          kind,
          [simulation.counters.attempts, simulation.completedAt, simulation.peakRetriesPerTick],
        ];
      }),
    );
    expect(results).toEqual({
      none: [361, 3150, 43],
      full: [239, 400, 15],
      equal: [252, 550, 18],
      decorrelated: [195, 790, 8],
      randomized: [224, 420, 13],
    });
  });

  it("does more work and takes longer without jitter for every seed tried", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const none = run("none", seed);
      for (const kind of JITTER_KINDS.filter((k) => k !== "none")) {
        const jittered = run(kind, seed);
        expect(jittered.counters.attempts, `${kind} seed ${seed}`).toBeLessThan(
          none.counters.attempts,
        );
        expect(jittered.completedAt, `${kind} seed ${seed}`).toBeLessThan(
          none.completedAt as number,
        );
      }
    }
  });

  it("finishes later with equal jitter than with full jitter for every seed tried", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(run("equal", seed).completedAt).toBeGreaterThan(
        run("full", seed).completedAt as number,
      );
    }
  });

  it("keeps the wait it chose on each client, within the policy", () => {
    const simulation = run("full");
    for (const client of simulation.clients) {
      if (client.lastWaitMs !== null) {
        expect(client.lastWaitMs).toBeLessThan(POLICY.exponentialMaxWaitDurationMs);
      }
    }
  });

  it("replays the same thumbnail run every time", () => {
    const first = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    const second = replayThumbnail(THUMBNAIL_SCENARIO.periodMs);
    expect(first.none.counters).toEqual(second.none.counters);
    expect(first.none.completedAt).toBe(3150);
    expect(first.full.completedAt).toBe(400);
    expect(first.full.counters.attempts).toBe(239);
  });

  it("shows the no-jitter run waiting between spikes at the reduced-motion still frame", () => {
    const { none, full } = replayThumbnail(THUMBNAIL_SCENARIO.stillAtMs);
    expect(none.remaining).toBe(32);
    expect(none.clients.filter((client) => client.phase === "waiting").length).toBe(32);
    expect(full.remaining).toBe(0);
  });
});
