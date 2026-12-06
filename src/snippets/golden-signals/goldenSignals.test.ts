import { describe, expect, it } from "vitest";

import {
  goldenSignals,
  histogramQuantile,
  overThreshold,
  type Reading,
} from "@/snippets/golden-signals/goldenSignals";

const LE = [0.005, 0.025, 0.05, 0.1, 0.25, Infinity];
const cumulative = (perBucket: number[]) => {
  let sum = 0;
  return perBucket.map((n, i) => ({ le: LE[i]!, count: (sum += n) }));
};
const zero: Reading = {
  at: 0,
  requests: {},
  buckets: { ok: cumulative([0, 0, 0, 0, 0, 0]), error: cumulative([0, 0, 0, 0, 0, 0]) },
  durationSum: { ok: 0, error: 0 },
  busySeconds: 0,
  poolSize: 8,
};

describe("golden-signals goldenSignals", () => {
  it("reads 10 s of healthy traffic", () => {
    // 1,000 requests, all fine, about 20 ms each; 21.3 worker-seconds over 80 worker-seconds.
    const after: Reading = {
      ...zero,
      at: 10,
      requests: { "200": 1000 },
      buckets: { ok: cumulative([0, 700, 295, 5, 0, 0]), error: zero.buckets.error },
      durationSum: { ok: 21.3, error: 0 },
      busySeconds: 21.3,
    };
    const s = goldenSignals(zero, after);
    expect(s.traffic).toBe(100);
    expect(s.errorRatio).toBe(0);
    // Rank 990 falls in (0.025, 0.05], 290 of its 295 in.
    expect(s.latencyOk).toBeCloseTo(0.025 + 0.025 * (290 / 295), 9);
    expect(Number.isNaN(s.latencyError)).toBe(true);
    expect(s.saturation).toBeCloseTo(0.266, 3);
    expect(overThreshold(s)).toEqual([]);
  });

  it("keeps the latency of successful requests apart from fast failures", () => {
    // 400 of 1,000 fail in 1 ms: the error ratio rises, the mean of all requests falls, the
    // successful requests stay where they were.
    const after: Reading = {
      ...zero,
      at: 10,
      requests: { "200": 600, "500": 400 },
      buckets: {
        ok: cumulative([0, 420, 177, 3, 0, 0]),
        error: cumulative([400, 0, 0, 0, 0, 0]),
      },
      durationSum: { ok: 12.8, error: 0.4 },
      busySeconds: 12.8,
    };
    const s = goldenSignals(zero, after);
    expect(s.errorRatio).toBe(0.4);
    expect(s.latencyMeanAll).toBeCloseTo(0.0132, 4);
    expect(s.latencyMeanOk).toBeCloseTo(0.0213, 4);
    expect(s.latencyError).toBeLessThan(0.005);
    expect(overThreshold(s)).toEqual(["errorRatio"]);
  });

  it("flags saturation and slow successes", () => {
    const after: Reading = {
      ...zero,
      at: 10,
      requests: { "200": 3000 },
      buckets: { ok: cumulative([0, 1000, 1000, 600, 400, 0]), error: zero.buckets.error },
      durationSum: { ok: 180, error: 0 },
      busySeconds: 72,
    };
    expect(overThreshold(goldenSignals(zero, after))).toEqual([
      "latencyOk",
      "traffic",
      "saturation",
    ]);
  });

  it("interpolates like histogram_quantile", () => {
    const buckets = cumulative([0, 50, 50, 0, 0, 0]);
    expect(histogramQuantile(0.5, buckets)).toBeCloseTo(0.025, 9);
    expect(histogramQuantile(0.75, buckets)).toBeCloseTo(0.0375, 9);
    expect(Number.isNaN(histogramQuantile(0.5, zero.buckets.ok))).toBe(true);
  });
});
