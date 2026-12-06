import { describe, expect, it } from "vitest";

import {
  fitUsl,
  instancesFor,
  peakInstances,
  relativeCapacity,
} from "@/snippets/horizontal-scaling/usl";

describe("horizontal-scaling usl", () => {
  it("is linear without contention or coherency and Amdahl's law with beta 0", () => {
    expect(relativeCapacity(8, { alpha: 0, beta: 0 })).toBe(8);
    // Amdahl: 10% serial work caps the speedup below 1 / 0.1 = 10.
    expect(relativeCapacity(1_000, { alpha: 0.1, beta: 0 })).toBeLessThan(10);
    expect(relativeCapacity(1_000, { alpha: 0.1, beta: 0 })).toBeGreaterThan(9.9);
    expect(peakInstances({ alpha: 0.1, beta: 0 })).toBe(Infinity);
  });

  it("peaks at sqrt((1 - alpha) / beta) and falls after", () => {
    const model = { alpha: 0.05, beta: 0.002 };
    const peak = peakInstances(model);
    expect(peak).toBeCloseTo(Math.sqrt(0.95 / 0.002), 10);
    const n = Math.round(peak);
    expect(relativeCapacity(n, model)).toBeGreaterThan(relativeCapacity(n - 5, model));
    expect(relativeCapacity(n, model)).toBeGreaterThan(relativeCapacity(n + 5, model));
  });

  it("recovers the coefficients of measurements the model produced", () => {
    const model = { alpha: 0.08, beta: 0.004 };
    const measurements = [1, 2, 4, 8, 16, 32].map((n) => ({
      instances: n,
      throughput: 120 * relativeCapacity(n, model),
    }));
    const fit = fitUsl(measurements);
    expect(fit.alpha).toBeCloseTo(model.alpha, 6);
    expect(fit.beta).toBeCloseTo(model.beta, 6);
  });

  it("keeps both coefficients at zero or above", () => {
    // Slightly better than linear (noise) must not give a negative coefficient.
    const fit = fitUsl([
      { instances: 1, throughput: 100 },
      { instances: 2, throughput: 201 },
      { instances: 3, throughput: 303 },
    ]);
    expect(fit.alpha).toBeGreaterThanOrEqual(0);
    expect(fit.beta).toBeGreaterThanOrEqual(0);
    expect(() => fitUsl([{ instances: 2, throughput: 10 }])).toThrow();
  });

  it("plans instances for a target, or says the shared part caps it first", () => {
    expect(instancesFor(500, 100, { alpha: 0, beta: 0 })).toBe(5);
    // alpha 0.25 caps throughput below 4 x one instance.
    expect(instancesFor(450, 100, { alpha: 0.25, beta: 0 }, 200)).toBeNull();
    expect(instancesFor(200, 175, { alpha: 0.2509, beta: 0.11557 })).toBe(2);
    expect(instancesFor(250, 175, { alpha: 0.2509, beta: 0.11557 })).toBeNull();
  });
});
