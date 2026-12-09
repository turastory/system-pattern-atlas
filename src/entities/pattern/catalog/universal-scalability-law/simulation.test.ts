import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/universal-scalability-law/recordedRuns";
import {
  curveAt,
  measuredPeak,
  series,
} from "@/entities/pattern/catalog/universal-scalability-law/simulation";
import {
  fitAmdahl,
  fitUsl,
  meanAbsPercentError,
  peak,
} from "@/snippets/universal-scalability-law/usl";

const points = (variant: "free" | "lock" | "coherent") =>
  series(variant).opsPerS.map((throughput, i) => ({ n: RECORDED.workers[i]!, throughput }));

describe("universal-scalability-law model over the recorded runs", () => {
  // The lab fitted with the Go snippet; the TypeScript snippet must give the same numbers.
  it.each(["free", "lock", "coherent"] as const)("usl.ts reproduces the %s fit", (variant) => {
    const recorded = series(variant);
    const fit = fitUsl(points(variant));
    expect(fit.alpha).toBeCloseTo(recorded.usl.alpha, 4);
    expect(fit.beta).toBeCloseTo(recorded.usl.beta, 5);
    expect(meanAbsPercentError(fit, points(variant))).toBeCloseTo(recorded.usl.mapePct, 1);
    if (recorded.usl.peak !== null) expect(peak(fit)).toBeCloseTo(recorded.usl.peak, 1);
    const amdahl = fitAmdahl(points(variant));
    expect(amdahl.alpha).toBeCloseTo(recorded.amdahl.alpha, 4);
    expect(meanAbsPercentError(amdahl, points(variant))).toBeCloseTo(recorded.amdahl.mapePct, 1);
    const head = fitUsl(points(variant).filter((p) => p.n <= 4));
    expect(head.alpha).toBeCloseTo(recorded.head.alpha, 4);
    expect(head.beta).toBeCloseTo(recorded.head.beta, 5);
  });

  it("finds retrograde throughput only where workers share data", () => {
    expect(measuredPeak("free").n).toBe(10);
    expect(measuredPeak("coherent")).toEqual({ n: 4, relative: 2.64 });
    const coherent = series("coherent").relative;
    expect(coherent.at(-1)!).toBeLessThan(measuredPeak("coherent").relative);
  });

  it("draws the USL curve close to the coherent dots", () => {
    const curve = curveAt(series("coherent").usl);
    series("coherent").relative.forEach((r, i) =>
      expect(Math.abs(curve[i]! - r) / r).toBeLessThan(0.15),
    );
  });
});
