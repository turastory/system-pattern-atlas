import { describe, expect, it } from "vitest";

import { hangEvery, runPool } from "@/snippets/no-timeout/pool";

const jobs = hangEvery(200, 5);
const counts = (r: ReturnType<typeof runPool>) => [
  r.started,
  r.ok,
  r.timedOut,
  r.inFlight,
  r.notStarted,
];

describe("a worker pool calling a dependency that sometimes never answers", () => {
  it("stops once every worker waits on a call that has no timeout", () => {
    const r = runPool({ workers: 10, jobs, timeoutMs: 0, okMs: 2 });
    // Jobs 0 to 49 start: 40 answer, 10 wait forever; 150 never start.
    expect(counts(r)).toEqual([50, 40, 0, 10, 150]);
    expect(
      r.runs
        .filter((run) => run.outcome === "waiting")
        .map((run) => run.worker)
        .toSorted((a, b) => a - b),
    ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("finishes every job when each call has a timeout", () => {
    const r = runPool({ workers: 10, jobs, timeoutMs: 100, okMs: 2 });
    expect(counts(r)).toEqual([200, 160, 40, 0, 0]);
    expect(Math.max(...r.runs.map((run) => run.endMs))).toBeLessThan(Infinity);
  });

  it("does not depend on how fast the answered calls are", () => {
    for (const okMs of [0.1, 2, 50])
      expect(counts(runPool({ workers: 10, jobs, timeoutMs: 0, okMs }))).toEqual([
        50, 40, 0, 10, 150,
      ]);
  });

  it("puts every hung job on its own worker", () => {
    const r = runPool({ workers: 3, jobs: hangEvery(30, 2), timeoutMs: 0, okMs: 1 });
    expect(counts(r)).toEqual([6, 3, 0, 3, 24]);
  });
});
