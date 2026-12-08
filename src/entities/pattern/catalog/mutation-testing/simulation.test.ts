import { describe, expect, it } from "vitest";

import {
  counts,
  outcomeOf,
  rowsOf,
  score,
  type SceneId,
} from "@/entities/pattern/catalog/mutation-testing/simulation";

describe("mutation-testing scenes", () => {
  it("counts the mutants each suite killed and left alive", () => {
    expect(counts("weak")).toEqual({ killed: 20, survived: 9 });
    expect(counts("strong")).toEqual({ killed: 28, survived: 1 });
  });

  it("computes the score as Stryker defines it", () => {
    expect(score(20, 9)).toBe(68.97);
    expect(score(28, 1)).toBe(96.55);
  });

  it("groups mutants by source line, with the qty check surviving under both suites", () => {
    const strong = rowsOf("strong");
    expect(strong.map((row) => row.line)).toEqual([13, 15, 16, 17, 22, 23, 27, 28, 29, 31, 34, 36]);
    const qty = strong.find((row) => row.line === 16);
    expect(qty?.mutants.filter((m) => m.status === "Survived")).toHaveLength(1);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["coverage", "weak", "strong", "equivalent", "cost"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
