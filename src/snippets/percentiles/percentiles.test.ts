import { describe, expect, it } from "vitest";

import {
  histogramQuantile,
  mean,
  mergeBuckets,
  percentile,
  samplesBeyondMax,
  shareOverBackendPercentile,
  toBuckets,
} from "@/snippets/percentiles/percentiles";

const fast = (n: number) => Array.from({ length: n }, () => 0.002);

describe("percentiles", () => {
  it("shows a mean that is neither the typical nor the slow request", () => {
    // 95 requests of 2 ms and 5 of 1 s.
    const values = [...fast(95), ...Array.from({ length: 5 }, () => 1)];
    expect(mean(values)).toBeCloseTo(0.0519);
    expect(percentile(values, 0.5)).toBe(0.002);
    expect(percentile(values, 0.99)).toBe(1);
  });

  it("uses nearest rank", () => {
    const values = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(values, 0.5)).toBe(50);
    expect(percentile(values, 0.99)).toBe(99);
    expect(percentile(values, 0.999)).toBe(100);
  });

  it("needs 100 samples before p99 is not the maximum, 1,000 for p99.9", () => {
    expect(samplesBeyondMax(0.99)).toBe(100);
    expect(samplesBeyondMax(0.999)).toBe(1000);
    const values = Array.from({ length: 1000 }, (_, i) => i);
    expect(percentile(values, 0.999)).toBe(998);
    expect(percentile(values.slice(0, 999), 0.999)).toBe(998);
  });

  it("merges bucket counts and matches the promtool test", () => {
    // Same per-minute counts as prometheus-rules.test.yml.
    const le = [0.005, 0.5, 1, Infinity];
    const a = toBuckets([...fast(384), ...Array.from({ length: 16 }, () => 0.75)], le);
    const others = [300, 200, 100].map((n) => toBuckets(fast(n), le));
    const each = [a, ...others].map((buckets) => histogramQuantile(0.99, buckets));
    expect(each[0]).toBeCloseTo(0.875);
    expect(each[1]).toBeCloseTo(0.00495);
    expect(mean(each)).toBeCloseTo(0.2224625);
    expect(histogramQuantile(0.99, mergeBuckets([a, ...others]))).toBeCloseTo(0.6875);
  });

  it("refuses to merge buckets with different bounds", () => {
    expect(() => mergeBuckets([toBuckets([1], [1, Infinity]), toBuckets([1])])).toThrow();
  });

  it("returns the highest finite bound for a rank in +Inf", () => {
    expect(histogramQuantile(0.99, toBuckets([20, 30], [0.1, 10, Infinity]))).toBe(10);
  });

  it("gives 1 - 0.99^n for requests that wait on n backends", () => {
    expect(shareOverBackendPercentile(1)).toBeCloseTo(0.01);
    expect(shareOverBackendPercentile(100)).toBeCloseTo(0.634, 3);
  });
});
