import { describe, expect, it } from "vitest";

import {
  amdahlAt,
  FIXED,
  gustafsonAt,
  meanSerialFractionN,
  SCALED,
  WORKERS,
} from "@/entities/pattern/catalog/gustafsons-law/simulation";
import { amdahlSpeedup, fixedSizeFraction, scaledSpeedup } from "@/snippets/gustafsons-law/speedup";

describe("gustafsons-law model over the recorded runs", () => {
  // The lab predicted with the Go snippet; the TypeScript snippet must give the same numbers.
  it("speedup.ts reproduces the lab's predictions", () => {
    WORKERS.forEach((n, i) => {
      expect(amdahlSpeedup(FIXED.serialFraction, n)).toBeCloseTo(FIXED.amdahl[i]!, 1);
      expect(scaledSpeedup(SCALED.serialFractionN[i]!, n)).toBeCloseTo(SCALED.gustafson[i]!, 1);
      expect(fixedSizeFraction(SCALED.serialFractionN[i]!, n)).toBeCloseTo(
        SCALED.serialFractionOneConverted[i]!,
        3,
      );
    });
  });

  it("measures speedup from the recorded wall times", () => {
    WORKERS.forEach((_, i) => {
      expect(FIXED.wallMs[0]! / FIXED.wallMs[i]!).toBeCloseTo(FIXED.speedup[i]!, 1);
      expect(SCALED.wallOneMs[i]! / SCALED.wallNMs[i]!).toBeCloseTo(SCALED.speedup[i]!, 1);
    });
  });

  it("finds the scaled job ahead of the fixed one from 4 workers on", () => {
    WORKERS.forEach((n, i) => {
      if (n >= 4) expect(SCALED.speedup[i]!).toBeGreaterThan(FIXED.speedup[i]!);
    });
    expect(meanSerialFractionN).toBeCloseTo(0.106, 3);
    expect(gustafsonAt(1)).toBeCloseTo(1, 12);
    expect(amdahlAt(1)).toBeCloseTo(1, 12);
  });
});
