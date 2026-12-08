import { describe, expect, it } from "vitest";

import {
  outcomeOf,
  seedFailed,
  shownLength,
  sweptBy,
  type SceneId,
} from "@/entities/pattern/catalog/property-based-testing/simulation";

describe("property-based-testing scenes", () => {
  it("sweeps the seeds and counts the ones that found the bug", () => {
    expect(sweptBy("plain", 1)).toEqual({ swept: 100, failed: 0 });
    expect(sweptBy("medium", 0.1)).toEqual({ swept: 10, failed: 1 });
    expect(sweptBy("medium", 1)).toEqual({ swept: 100, failed: 10 });
    expect(sweptBy("runs", 0.5)).toEqual({ swept: 50, failed: 50 });
    expect(seedFailed("medium", 9)).toBe(true);
    expect(seedFailed("medium", 10)).toBe(false);
  });

  it("shrinks from the raw input to ten letters", () => {
    expect(shownLength(0)).toBe(91);
    expect(shownLength(0.45)).toBeLessThan(91);
    expect(shownLength(0.45)).toBeGreaterThan(10);
    expect(shownLength(1)).toBe(10);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["examples", "plain", "runs", "shrink", "seed"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
