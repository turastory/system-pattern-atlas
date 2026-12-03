import { describe, expect, it } from "vitest";

import {
  BACKEND,
  REJECT_COST,
  SURGE,
  THUMBNAIL_SCENARIO,
  ThrottleRun,
} from "@/entities/pattern/catalog/adaptive-throttling/simulation";

describe("adaptive throttling simulation", () => {
  const none = new ThrottleRun({
    load: SURGE,
    backend: BACKEND,
    rejectCost: REJECT_COST,
    runMs: 5000,
    seed: 7,
  });

  it("accepts everything while the client sends under capacity", () => {
    expect(none.rates(200, 1000)).toEqual({ attempted: 80, local: 0, accepted: 80, rejected: 0 });
  });

  it("spends most of the backend on rejections with no throttle", () => {
    // a + 0.25 x (300 - a) = 100 gives a = 33.
    expect(none.rates(3000, 5000)).toEqual({
      attempted: 300,
      local: 0,
      accepted: 34,
      rejected: 267,
    });
  });

  describe("thumbnail", () => {
    const run = new ThrottleRun(THUMBNAIL_SCENARIO.base);

    it("lets the backend reject first, then drops about half at the client", () => {
      expect(run.rates(1000, 1500).rejected).toBeGreaterThan(200);
      const steady = run.rates(3000, 5000);
      expect(steady.local).toBe(144);
      expect(steady.accepted).toBe(82);
      expect(run.at(THUMBNAIL_SCENARIO.stillAtMs).p).toBeGreaterThan(0.4);
    });

    it("replays the same run for the same seed", () => {
      expect(new ThrottleRun(THUMBNAIL_SCENARIO.base).frames).toEqual(run.frames);
    });
  });
});
