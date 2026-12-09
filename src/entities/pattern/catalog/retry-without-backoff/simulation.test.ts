import { describe, expect, it } from "vitest";

import {
  AXIS_MS,
  perSecond,
  replay,
  SCENE_RUNS,
} from "@/entities/pattern/catalog/retry-without-backoff/simulation";

describe("retry-without-backoff scenes", () => {
  it("draws 60 windows of 100 ms for every run of every scene", () => {
    for (const runs of Object.values(SCENE_RUNS))
      for (const name of runs) expect(perSecond(name)).toHaveLength(AXIS_MS / 100);
  });

  it("keeps attempts above capacity after the outage only without backoff", () => {
    const after = (name: "now" | "fixed" | "jitter") =>
      perSecond(name).filter((w) => w.startMs >= 3_000);
    expect(after("now").every((w) => w.attempts > 1_000)).toBe(true);
    expect(after("fixed").every((w) => w.attempts > 1_000)).toBe(true);
    expect(after("jitter").every((w) => w.attempts === 300)).toBe(true);
  });

  it("completes nothing after the outage when the queue holds abandoned attempts", () => {
    const late = replay("now").windows.filter((w) => w.startMs >= 2_500);
    expect(late.every((w) => w.successes === 0 && w.wasted > 0)).toBe(true);
  });
});
