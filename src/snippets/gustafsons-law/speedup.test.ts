import { describe, expect, it } from "vitest";

import {
  amdahlSpeedup,
  fixedSizeFraction,
  scaledSpeedup,
  serialFraction,
  speedup,
} from "@/snippets/gustafsons-law/speedup";

describe("gustafsons-law speedup.ts", () => {
  // Figure 1 of Gustafson, "Reevaluating Amdahl's Law" (CACM 31(5), 1988): Amdahl speedup on
  // 1024 processors at the 0, 1, 2 and 4 percent ticks, rounded as the figure labels them.
  it("reproduces the Amdahl curve of Gustafson's Figure 1", () => {
    expect([0, 0.01, 0.02, 0.04].map((s) => Math.round(amdahlSpeedup(s, 1024)))).toEqual([
      1024, 91, 48, 24,
    ]);
  });

  it("gives a line for the scaled speedup", () => {
    expect(scaledSpeedup(0.004, 1024)).toBeCloseTo(1019.908, 3);
    expect(scaledSpeedup(0.008, 1024)).toBeCloseTo(1015.816, 3);
    expect(scaledSpeedup(0.3, 1)).toBe(1);
  });

  it("agrees with Amdahl once the serial share is measured on the same job", () => {
    for (const n of [2, 8, 64, 1024])
      for (const sPrime of [0.001, 0.1, 0.5])
        expect(amdahlSpeedup(fixedSizeFraction(sPrime, n), n)).toBeCloseTo(
          scaledSpeedup(sPrime, n),
          9,
        );
  });

  it("measures the serial share and the speedup from runs", () => {
    const one = { workers: 1, wallMs: 10, serialMs: 1 };
    const eight = { workers: 8, wallMs: 2.125, serialMs: 1 };
    expect(serialFraction(one)).toBeCloseTo(0.1, 12);
    expect(speedup(one, eight)).toBeCloseTo(amdahlSpeedup(0.1, 8), 9);
  });
});
