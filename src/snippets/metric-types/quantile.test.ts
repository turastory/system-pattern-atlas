import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  type Bucket,
  counterIncrease,
  counterResets,
  histogramQuantile,
  mergeBuckets,
  nearestRank,
} from "@/snippets/metric-types/quantile";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/metric-types/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));
const value = (run: string, node: string, metric: string) => {
  const found = rows.find((cells) => cells[0] === run && cells[5] === node && cells[6] === metric);
  if (!found) throw new Error(`no row ${run} ${node} ${metric}`);
  return found[7]!;
};
const buckets = (text: string): Bucket[] =>
  text.split(",").map((pair) => {
    const [le, count] = pair.split(":");
    return { le: le === "+Inf" ? Infinity : Number(le), count: Number(count) };
  });

describe("metric-types quantile", () => {
  it("adds counter increments across a reset", () => {
    // 180 before the restart, then 30 counted from zero and 60 more.
    expect(counterIncrease([0, 60, 120, 180, 30, 90])).toBe(270);
    expect(counterResets([0, 60, 120, 180, 30, 90])).toBe(1);
    expect(counterIncrease([5, 5, 5])).toBe(0);
  });

  it("matches the recorded counter samples across the restart", () => {
    const samples = value("mt/counter", "prometheus", "counter_samples")
      .split(",")
      .map((pair) => Number(pair.split(":")[1]));
    expect(counterIncrease(samples)).toBe(Number(value("mt/counter", "derived", "adjusted_delta")));
    expect(counterResets(samples)).toBe(Number(value("mt/counter", "prometheus", "resets")));
  });

  it("interpolates inside the bucket like histogram_quantile", () => {
    // The promtool test in rules.test.yml: 96, 120, 120 summed by le, 0.9-quantile 0.375.
    const merged = mergeBuckets([
      [
        { le: 0.25, count: 96 },
        { le: 0.5, count: 100 },
        { le: Infinity, count: 100 },
      ],
      [
        { le: 0.25, count: 0 },
        { le: 0.5, count: 20 },
        { le: Infinity, count: 20 },
      ],
    ]);
    expect(merged.map((bucket) => bucket.count)).toEqual([96, 120, 120]);
    expect(histogramQuantile(0.9, merged)).toBe(0.375);
    expect(
      histogramQuantile(0.99, [
        { le: 0.5, count: 10 },
        { le: Infinity, count: 20 },
      ]),
    ).toBe(0.5);
    expect(histogramQuantile(0.5, [{ le: 1, count: 0 }])).toBeNaN();
  });

  it("gives Prometheus 3.8.0's answers on the recorded buckets", () => {
    const merged = buckets(value("mt/dist", "all", "coarse_buckets"));
    for (const tag of ["p50", "p90", "p99"]) {
      const phi = Number(tag.slice(1)) / 100;
      expect(histogramQuantile(phi, merged)).toBeCloseTo(
        Number(value("mt/dist", "all", `coarse_${tag}`)),
        4,
      );
    }
    const spike = buckets(value("mt/spike", "mt-spike", "coarse_buckets"));
    expect(histogramQuantile(0.99, spike)).toBeCloseTo(
      Number(value("mt/spike", "mt-spike", "coarse_p99")),
      4,
    );
  });

  it("takes the true quantile by nearest rank", () => {
    expect(nearestRank([5, 1, 4, 2, 3], 0.5)).toBe(3);
    expect(nearestRank([5, 1, 4, 2, 3], 0.99)).toBe(5);
    expect(nearestRank([], 0.5)).toBeNaN();
  });
});
