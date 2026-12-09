import { describe, expect, it } from "vitest";

import {
  capacity,
  fitAmdahl,
  fitUsl,
  type Measurement,
  meanAbsPercentError,
  peak,
  type Usl,
} from "@/snippets/universal-scalability-law/usl";

// memcached 1.2.8 in Gunther, Subramanyam and Parvu (arXiv:1105.4301, Table 27.2):
// alpha 0.0255, beta 0.0210, peak 6.8121 threads.
const memcached: Usl = { alpha: 0.0255, beta: 0.021 };
const from = (model: Usl, ns: readonly number[]): Measurement[] =>
  ns.map((n) => ({ n, throughput: 50_000 * capacity(n, model) }));
const series = from(memcached, [1, 2, 4, 6, 8, 10, 12]);

describe("universal-scalability-law usl.ts", () => {
  it("puts the peak where the paper does", () => {
    expect(peak(memcached)).toBeCloseTo(6.8121, 4);
    expect(peak({ alpha: 0.1, beta: 0 })).toBe(Infinity);
  });

  it("recovers the coefficients it was given", () => {
    const fit = fitUsl(series);
    expect(fit.alpha).toBeCloseTo(memcached.alpha, 9);
    expect(fit.beta).toBeCloseTo(memcached.beta, 9);
    expect(meanAbsPercentError(fit, series)).toBeCloseTo(0, 9);
  });

  it("shows Amdahl overshooting a series that goes retrograde", () => {
    const amdahl = fitAmdahl(series);
    expect(amdahl.beta).toBe(0);
    expect(50_000 * capacity(12, amdahl)).toBeGreaterThan(series.at(-1)!.throughput);
    expect(meanAbsPercentError(amdahl, series)).toBeGreaterThan(5);
  });

  it("keeps coefficients at zero or above and needs a baseline", () => {
    expect(fitUsl(from({ alpha: 0, beta: 0 }, [1, 2, 4]))).toEqual({ alpha: 0, beta: 0 });
    const flat = fitUsl([
      { n: 1, throughput: 100 },
      { n: 2, throughput: 150 },
      { n: 4, throughput: 160 },
      { n: 8, throughput: 165 },
    ]);
    expect(flat.alpha).toBeGreaterThanOrEqual(0);
    expect(flat.beta).toBeGreaterThanOrEqual(0);
    expect(() => fitUsl([{ n: 2, throughput: 100 }])).toThrow(/n = 1/);
  });
});
