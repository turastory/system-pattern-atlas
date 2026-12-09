import { describe, expect, it } from "vitest";

import { fitSerial, limit, processorsFor, speedup } from "@/snippets/amdahls-law/amdahl";

describe("amdahls-law", () => {
  it("predicts the speedup and its limit", () => {
    expect(speedup(0, 8)).toBe(8);
    expect(speedup(0.2, 4)).toBeCloseTo(2.5, 12);
    expect(speedup(1, 64)).toBe(1);
    expect(limit(0.05)).toBeCloseTo(20, 12);
    // Gustafson's Figure 1: s = 1% on 1024 processors is about 91x.
    expect(Math.round(speedup(0.01, 1024))).toBe(91);
  });

  it("never passes 1 / s however many processors are added", () => {
    for (const s of [0.01, 0.05, 0.2, 0.5]) {
      let previous = 0;
      for (let n = 1; n <= 1 << 16; n *= 2) {
        const value = speedup(s, n);
        expect(value).toBeGreaterThan(previous);
        expect(value).toBeLessThan(limit(s));
        previous = value;
      }
    }
  });

  it("recovers s from exact speedups and ignores n = 1", () => {
    for (const s of [0, 0.05, 0.2, 0.5])
      expect(fitSerial([1, 2, 4, 8].map((n) => ({ n, speedup: speedup(s, n) })))).toBeCloseTo(
        s,
        12,
      );
    expect(fitSerial([{ n: 1, speedup: 1 }])).toBe(0);
  });

  it("finds the fewest processors for a target speedup", () => {
    expect(processorsFor(0.2, 2.5)).toBe(4);
    expect(processorsFor(0.2, 4)).toBe(16);
    expect(processorsFor(0.2, 5)).toBeUndefined();
    expect(processorsFor(0.05, 1)).toBe(1);
  });
});
