import { describe, expect, it } from "vitest";

import { BASE_PARAMS, EQUAL, simulate } from "@/entities/pattern/catalog/lb-algorithms/simulation";
import {
  frameAt,
  p99By,
  peaksBy,
  peakTimeline,
  TRIP_MS,
} from "@/entities/pattern/catalog/lb-algorithms/stage";

describe("load balancing stage helpers", () => {
  const run = simulate(BASE_PARAMS);

  it("shows requests in flight and the ones still on their way", () => {
    const job = run.jobs[10];
    if (!job) throw new Error("no job");
    const frame = frameAt(run, job.at);
    expect(frame.trips).toContainEqual(job);
    expect(frameAt(run, job.at + TRIP_MS).trips).not.toContainEqual(job);
    expect(frame.inFlight[job.backend]).toBeGreaterThan(0);
    expect(frame.seen).toBeNull();
  });

  it("shows the counts from the last refresh when they are stale", () => {
    const stale = simulate({ ...BASE_PARAMS, backends: EQUAL, rate: 400, staleMs: 100 });
    expect(frameAt(stale, 150).seen).toEqual(frameAt(stale, 100).inFlight);
  });

  it("keeps running peaks and the p99 of finished requests", () => {
    const timeline = peakTimeline(run);
    expect(peaksBy(timeline, -1, 4)).toEqual([0, 0, 0, 0]);
    expect(peaksBy(timeline, run.endMs, 4)).toEqual([2, 2, 2, 6]);
    expect(p99By(run, run.endMs)).toBe(87);
  });
});
