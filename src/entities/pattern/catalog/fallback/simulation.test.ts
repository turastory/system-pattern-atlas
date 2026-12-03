import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  BREAKER,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/fallback/simulation";

describe("fallback simulation", () => {
  it("answers from the shipping service while it is healthy", () => {
    const sim = replay(BASE_PARAMS, 1000);
    expect(sim.counts()).toMatchObject({ primary: 5, fixed: 0, error: 0 });
    expect(sim.maxLatency()).toBe(BASE_PARAMS.primaryMs);
  });

  it("passes errors on with no fallback, and returns the fixed value with one", () => {
    const outage = { mode: "error", fromMs: 0 } as const;
    expect(replay({ ...BASE_PARAMS, fallback: "none", outage }, 1000).counts().error).toBe(5);
    expect(replay({ ...BASE_PARAMS, outage }, 1000).counts().fixed).toBe(5);
  });

  it("falls back when the timeout fires on a hanging call", () => {
    const sim = replay({ ...BASE_PARAMS, outage: { mode: "hang", fromMs: 0 } }, 700);
    expect(sim.calls[0]).toMatchObject({ outcome: "fixed", doneAt: BASE_PARAMS.timeoutMs });
  });

  it("falls back at once on calls the open breaker rejects", () => {
    const sim = replay(
      { ...BASE_PARAMS, breaker: BREAKER, outage: { mode: "hang", fromMs: 0 } },
      3000,
    );
    expect(sim.breaker?.getState()).toBe("OPEN");
    const rejected = sim.calls.filter((call) => call.rejected);
    expect(rejected.length).toBeGreaterThan(0);
    expect(rejected.every((call) => call.outcome === "fixed" && call.doneAt === call.startAt)).toBe(
      true,
    );
  });

  it("overloads the database when every call falls back to it, failing other users too", () => {
    const sim = replay(
      { ...BASE_PARAMS, fallback: "database", outage: { mode: "error", fromMs: 0 } },
      3000,
    );
    expect(sim.databaseLoad().overloaded).toBe(true);
    expect(sim.counts().backgroundFailed).toBeGreaterThan(0);
  });

  it("replays the same thumbnail run every time", () => {
    const first = replay(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.runMs);
    const second = replay(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.runMs);
    expect(first.calls.map((call) => call.doneAt)).toEqual(second.calls.map((call) => call.doneAt));
    expect(first.counts()).toMatchObject({ primary: 4, fixed: 12, error: 0 });
  });

  it("shows the breaker open at the reduced-motion still frame", () => {
    expect(
      replay(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.stillAtMs).breaker?.getState(),
    ).toBe("OPEN");
  });
});
