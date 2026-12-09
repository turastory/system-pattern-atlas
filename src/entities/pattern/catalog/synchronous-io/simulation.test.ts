import { describe, expect, it } from "vitest";

import {
  RECORDED,
  type ModelRunName,
} from "@/entities/pattern/catalog/synchronous-io/recordedRuns";
import {
  storyRun,
  THUMB_RUNS,
  THUMB_THREADS,
} from "@/entities/pattern/catalog/synchronous-io/simulation";

const round = (value: number, digits: number) => Number(value.toFixed(digits));

describe("synchronous-io scenes", () => {
  it.each(Object.keys(RECORDED.model) as ModelRunName[])("replays %s from threads.ts", (name) => {
    const run = storyRun(name);
    const recorded = RECORDED.model[name];
    expect({
      arrived: run.arrived,
      answered: run.answered,
      timedOut: run.timedOut,
      p50Ms: round(run.p50Ms, 1),
      p99Ms: round(run.p99Ms, 1),
      maxQueued: run.maxQueued,
      meanBusy: round(run.meanBusy, 2),
      peakBusy: run.peakBusy,
      answeredPerSec: round(run.answeredPerSec, 2),
    }).toEqual(recorded);
    expect(run.timeline).toHaveLength(60);
  });

  it("loops a thumbnail where the blocking pool fills and queues and the async one does not", () => {
    const { blocking, async } = THUMB_RUNS;
    expect(blocking.peakBusy).toBe(THUMB_THREADS);
    expect(blocking.timeline.at(-1)!.queued).toBeGreaterThan(10);
    expect(async.maxQueued).toBe(0);
    expect(async.peakBusy).toBeLessThanOrEqual(3);
    expect(blocking.timeline).toHaveLength(60);
  });
});
