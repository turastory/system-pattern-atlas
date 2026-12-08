import { describe, expect, it } from "vitest";

import { bugResult } from "@/entities/pattern/catalog/test-pyramid/recordedRuns";
import {
  outcomeOf,
  suiteSummary,
  type SceneId,
} from "@/entities/pattern/catalog/test-pyramid/simulation";

describe("test-pyramid scenes", () => {
  it("sums the four bugs per suite", () => {
    expect(suiteSummary("cone")).toEqual({ caught: 4, failed: 11, inBugPkg: 5 });
    expect(suiteSummary("unit")).toEqual({ caught: 2, failed: 4, inBugPkg: 4 });
    expect(suiteSummary("pyramid")).toEqual({ caught: 4, failed: 7, inBugPkg: 6 });
  });

  it("counts failures in the bug's package", () => {
    expect(bugResult("cap", "cone")).toEqual({ failed: 3, inBugPkg: 0, caught: true });
    expect(bugResult("save", "pyramid")).toEqual({ failed: 2, inBugPkg: 1, caught: true });
    expect(bugResult("wiring", "unit")).toEqual({ failed: 0, inBugPkg: 0, caught: false });
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = [
      "cone",
      "coneBugs",
      "unitBugs",
      "pyramidBugs",
      "refactor",
      "pipeline",
    ];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
