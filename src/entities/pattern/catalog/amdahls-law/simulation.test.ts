import { describe, expect, it } from "vitest";

import { RECORDED, type Fraction } from "@/entities/pattern/catalog/amdahls-law/recordedRuns";
import {
  curve,
  fitOf,
  outcomeOf,
  refit,
  runsOf,
  scaledSpeedup,
  type SceneId,
} from "@/entities/pattern/catalog/amdahls-law/simulation";
import { limit, speedup } from "@/snippets/amdahls-law/amdahl";

const FRACTIONS: readonly Fraction[] = ["0.00", "0.05", "0.20", "0.50"];

describe("amdahls-law model over the recorded runs", () => {
  it("draws the model curves from the snippet", () => {
    expect(curve(0.05).at(-1)?.speedup).toBeCloseTo(9.143, 3);
    expect(curve(0.2).at(-1)?.speedup).toBeCloseTo(4, 12);
    expect(curve(0.5).at(-1)?.speedup).toBeCloseTo(1.882, 3);
    expect(limit(0.2)).toBeCloseTo(5, 12);
  });

  // The lab fitted s with the Go snippet; the TypeScript snippet must give the same s.
  it("refits the lab's serial fraction with amdahl.ts", () => {
    for (const fraction of FRACTIONS)
      expect(refit(fraction), fraction).toBeCloseTo(fitOf(fraction).fitS, 3);
  });

  it("measures speedup from the recorded times", () => {
    for (const fraction of FRACTIONS)
      for (const run of runsOf(fraction))
        expect(fitOf(fraction).t1Ms / run.bestMs, `${fraction} ${run.cpu}`).toBeCloseTo(
          run.speedup,
          1,
        );
  });

  it("finds the serial chain's share of time far above its share of items", () => {
    expect(fitOf("0.05").share).toBeGreaterThan(0.05 * 3);
    expect(RECORDED.fits["0.20"].share).toBeGreaterThan(0.2 * 2);
  });

  it("puts Gustafson's scaled speedup above Amdahl's at the same s", () => {
    expect(scaledSpeedup(0.05, 16)).toBeCloseTo(15.25, 12);
    expect(scaledSpeedup(0.05, 1)).toBe(1);
    expect(speedup(0.05, 16)).toBeLessThan(scaledSpeedup(0.05, 16));
  });

  it("ends every scene as expected", () => {
    for (const scene of ["curves", "fit", "returns", "flatten", "scaled"] as SceneId[])
      expect(outcomeOf(scene), scene).toBe("expected");
  });
});
