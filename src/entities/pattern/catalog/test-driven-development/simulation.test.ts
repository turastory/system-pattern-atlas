import { describe, expect, it } from "vitest";

import {
  behavior,
  BEHAVIOR_TESTS,
  coverageOf,
  failureOf,
  HELPER_TESTS,
  KATA,
  killed,
  MUTANTS,
  outcomeOf,
  phaseCounts,
  STEP,
  type SceneId,
} from "@/entities/pattern/catalog/test-driven-development/simulation";

describe("test-driven-development scenes", () => {
  it("grows seven behaviour tests and two helper tests", () => {
    expect(BEHAVIOR_TESTS).toHaveLength(7);
    expect(HELPER_TESTS).toHaveLength(2);
  });

  it("counts the kata's commits by phase", () => {
    expect(KATA).toHaveLength(17);
    expect(phaseCounts(KATA)).toEqual({ list: 1, red: 6, green: 6, refactor: 3, test: 1 });
  });

  it("catches the later refactor's first try with the perfect game", () => {
    expect(behavior(STEP.firstTry).failed).toEqual(["scores 300 for a perfect game"]);
    expect(failureOf(STEP.firstTry, "scores 300 for a perfect game")).toBe(
      "AssertionError: expected 190 to be 300",
    );
  });

  it("covers every branch yet lets two mutants live", () => {
    expect(coverageOf(STEP.final).branches).toEqual({ covered: 14, total: 14 });
    expect(killed()).toBe(6);
    expect(MUTANTS.filter((m) => !m.killed).map((m) => m.id)).toEqual(["m1", "m7"]);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["list", "cycle", "safety", "brittle", "mutants"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
