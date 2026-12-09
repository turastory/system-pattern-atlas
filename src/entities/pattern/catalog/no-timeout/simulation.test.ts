import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/no-timeout/recordedRuns";
import {
  POOL_AXIS_MS,
  replayPool,
  THUMB_AXIS_MS,
  THUMB_POOL,
} from "@/entities/pattern/catalog/no-timeout/simulation";

describe("no-timeout scenes", () => {
  it("ends every call of the timeout runs inside the pool axis", () => {
    const r = replayPool("clientTimeout");
    expect(Math.max(...r.runs.map((run) => run.endMs))).toBeLessThan(POOL_AXIS_MS);
  });

  it("leaves every thumbnail worker waiting inside its axis", () => {
    expect([THUMB_POOL.ok, THUMB_POOL.inFlight, THUMB_POOL.notStarted]).toEqual([20, 5, 15]);
    const lastStart = Math.max(...THUMB_POOL.runs.map((run) => run.startMs));
    expect(lastStart).toBeLessThan(THUMB_AXIS_MS);
  });

  it("matches the recorded timeout and deadline runs with the same replay", () => {
    expect(RECORDED.pool.clientTimeout).toEqual(RECORDED.pool.contextDeadline);
  });
});
