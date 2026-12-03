import { describe, expect, it } from "vitest";

import {
  capacityRps,
  ConcurrencyRun,
  HALF_WORKERS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/simulation";

describe("adaptive concurrency limit simulation", () => {
  it("serves 640/s with 32 workers and 320/s with 16", () => {
    expect(HALF_WORKERS.map(capacityRps)).toEqual([640, 320]);
  });

  it("holds a fixed limit: the queue grows and latency doubles when workers halve", () => {
    const run = new ConcurrencyRun({
      limit: { kind: "fixed", limit: 36 },
      arrivalRps: 800,
      server: HALF_WORKERS,
      runMs: 4500,
    });
    expect(run.summary(1000, 2000)).toEqual({ p90: 65, doneRps: 640, rejectedRps: 160 });
    expect(run.summary(2500, 4500)).toEqual({ p90: 135, doneRps: 320, rejectedRps: 480 });
    expect(run.at(3000)).toMatchObject({ limit: 36, inflight: 36, busy: 16, queued: 20 });
  });

  describe("thumbnail", () => {
    const run = new ConcurrencyRun(THUMBNAIL_SCENARIO.base);

    it("settles near 40 with 32 workers", () => {
      expect(run.limitRange(1000, 2000)).toEqual({ min: 39, max: 41 });
      expect(run.summary(1000, 2000).p90).toBe(70);
    });

    it("falls to about 20 after half the workers go away, latency near minRTT", () => {
      expect(run.limitRange(2500, 4500)).toEqual({ min: 18, max: 24 });
      expect(run.summary(2500, 4500)).toEqual({ p90: 86, doneRps: 320, rejectedRps: 479 });
      expect(run.at(THUMBNAIL_SCENARIO.stillAtMs).workers).toBe(16);
    });
  });
});
