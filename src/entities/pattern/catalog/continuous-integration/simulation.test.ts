import { describe, expect, it } from "vitest";

import {
  CALLER_DAYS,
  conflictLines,
  EDGE_TEST_DAY,
  foundOn,
  LINE_MOVED_DAY,
  mergeOf,
  outcomeOf,
  redBranchBuilds,
  RENAME_DAY,
  run,
  staleCallSites,
  type SceneId,
} from "@/entities/pattern/catalog/continuous-integration/simulation";

describe("continuous-integration scenes", () => {
  it("leaves more lines in conflict when merging once a week", () => {
    expect(run("daily").summary).toMatchObject({
      merges: 20,
      conflictedMerges: 5,
      files: 5,
      lines: 12,
    });
    expect(run("weekly").summary).toMatchObject({
      merges: 4,
      conflictedMerges: 3,
      files: 4,
      lines: 28,
    });
    expect(conflictLines(mergeOf("weekly", 5, "dan")!)).toBe(15);
  });

  it("finds both semantic conflicts on the day in the daily history and on day 5 in the weekly one", () => {
    expect([RENAME_DAY, EDGE_TEST_DAY, LINE_MOVED_DAY]).toEqual([1, 2, 3]);
    expect(CALLER_DAYS).toEqual([1, 2, 4, 5]);
    expect([foundOn("daily", "Vet"), foundOn("daily", "Test")]).toEqual([1, 3]);
    expect([foundOn("weekly", "Vet"), foundOn("weekly", "Test")]).toEqual([5, 5]);
    expect([staleCallSites("daily"), staleCallSites("weekly")]).toEqual([1, 4]);
  });

  it("keeps every branch green all week while integration was broken", () => {
    expect(run("weekly").summary.greenBranchBuilds).toBe(20);
    expect(redBranchBuilds("daily").map((b) => `${b.day} ${b.dev}`)).toEqual(["3 dan"]);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["weekly", "daily", "semantic", "gate", "untested"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
