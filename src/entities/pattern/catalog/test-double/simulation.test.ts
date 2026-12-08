import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/test-double/recordedRuns";
import {
  cellsOf,
  outcomeOf,
  TEST_NAMES,
  type SceneId,
} from "@/entities/pattern/catalog/test-double/simulation";

describe("test-double scenes", () => {
  it("names as many tests as each suite ran", () => {
    for (const [suite, names] of Object.entries(TEST_NAMES))
      expect(names.length, suite).toBe(RECORDED.runs.v1[suite as keyof typeof TEST_NAMES].tests);
  });

  it("marks every recorded failure on a named test", () => {
    for (const state of ["v2-drift", "v1-refactor"] as const)
      for (const suite of Object.keys(TEST_NAMES) as (keyof typeof TEST_NAMES)[])
        expect(
          cellsOf(state, suite).filter((cell) => cell.failed).length,
          `${state} ${suite}`,
        ).toBe(RECORDED.runs[state][suite].failed.length);
  });

  it("keeps the mock suite green on the drift and red on the refactor", () => {
    expect(cellsOf("v2-drift", "mock").some((cell) => cell.failed)).toBe(false);
    expect(cellsOf("v1-refactor", "mock").filter((cell) => cell.failed)).toHaveLength(3);
    expect(cellsOf("v2-drift", "fake").filter((cell) => cell.failed)).toHaveLength(2);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["seam", "kinds", "mock", "drift", "fake", "refactor"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
