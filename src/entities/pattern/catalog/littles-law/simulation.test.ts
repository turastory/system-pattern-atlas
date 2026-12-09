import { describe, expect, it } from "vitest";

import {
  AREA_SECONDS,
  areaUntil,
  areaWindow,
  gapOf,
  inSystemAt,
  outcomeOf,
  rateRuns,
  type SceneId,
} from "@/entities/pattern/catalog/littles-law/simulation";
import { lambdaW } from "@/snippets/littles-law/little";

describe("littles-law simulation", () => {
  it("computes the constructed example through the snippet's Meter", () => {
    const window = areaWindow();
    expect(window.l).toBeCloseTo(1.25, 12);
    expect(window.lambda).toBeCloseTo(0.75, 12);
    expect(window.w).toBeCloseTo(5 / 3, 12);
    expect(lambdaW(window)).toBeCloseTo(window.l, 12);
  });

  it("draws the step curve and its area", () => {
    expect([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t) => inSystemAt(t))).toEqual([
      1, 1, 2, 2, 2, 2, 0, 0,
    ]);
    expect(areaUntil(1)).toBe(1);
    expect(areaUntil(2)).toBe(3);
    expect(areaUntil(AREA_SECONDS)).toBe(5);
  });

  it("keeps L and λW within 0.4% at every rate on 8 workers", () => {
    for (const run of rateRuns()) expect(gapOf(run)).toBeLessThan(0.004);
  });

  it("ends every scene as expected", () => {
    for (const scene of ["area", "sweep", "pool", "unstable", "tail"] as SceneId[])
      expect(outcomeOf(scene), scene).toBe("expected");
  });
});
