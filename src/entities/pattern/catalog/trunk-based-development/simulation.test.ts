import { describe, expect, it } from "vitest";

import {
  ABSTRACTION_STEPS,
  APPLY_DAY,
  CAP_DAY,
  commitDays,
  COUPON_BRANCH,
  merges,
  outcomeOf,
  PRICING_BRANCH,
  SUMMARY,
  type SceneId,
} from "@/entities/pattern/catalog/trunk-based-development/simulation";

describe("trunk-based-development scenes", () => {
  it("merged the long feature branches late, past the 48 hour limit", () => {
    expect([COUPON_BRANCH.ageHours, PRICING_BRANCH.ageHours]).toEqual([103, 54]);
    expect(SUMMARY.feature).toMatchObject({ merges: 7, conflictedMerges: 2, conflictLines: 9 });
    expect(commitDays(COUPON_BRANCH)).toEqual([1, 2, 3, 4, 5]);
    expect(commitDays(PRICING_BRANCH)).toEqual([1, 2, 3]);
  });

  it("merged every trunk change the same day without conflicts", () => {
    expect(SUMMARY.trunk).toMatchObject({ merges: 14, maxAgeHours: 7, conflictedMerges: 0 });
    for (const merge of merges("trunk")) expect(commitDays(merge)).toEqual([merge.day]);
  });

  it("took four branch-by-abstraction steps and applied the coupon before its cap", () => {
    expect(ABSTRACTION_STEPS.map((s) => s.day)).toEqual([1, 2, 3, 4]);
    expect([APPLY_DAY, CAP_DAY]).toEqual([2, 4]);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["feature", "trunk", "flag", "abstraction", "cost"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
