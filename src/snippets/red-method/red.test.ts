import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { type Bucket, histogramQuantile, red, type Reading } from "@/snippets/red-method/red";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/red-method/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const value = (metric: string, tMs: number) => {
  const found = rows.find((r) => r[6] === metric && Number(r[4]) === tMs);
  if (!found) throw new Error(`no ${metric} at ${tMs}`);
  return found[7]!;
};
const buckets = (text: string): Bucket[] =>
  text.split(",").map((pair) => {
    const [le, count] = pair.split(":");
    return { le: le === "+Inf" ? Infinity : Number(le), count: Number(count) };
  });
const reading = (tMs: number): Reading => {
  const requests: Record<string, Record<string, number>> = {};
  for (const pair of value("raw_requests", tMs).split(",")) {
    const [key = "", count] = pair.split(":");
    const [route = "", code = ""] = key.split("|");
    (requests[route] ??= {})[code] = Number(count);
  }
  return {
    at: tMs / 1000,
    requests,
    buckets: { "/api/cart": buckets(value("raw_buckets", tMs)) },
  };
};

describe("red.ts", () => {
  it("interpolates inside the bucket the rank falls in", () => {
    const b = buckets("0.025:280,0.25:294,0.5:300,+Inf:300");
    expect(histogramQuantile(0.99, b)).toBeCloseTo(0.375, 10);
    expect(histogramQuantile(0.5, b)).toBeCloseTo((0.025 * 150) / 280, 10);
    expect(histogramQuantile(0.99, buckets("0.5:0,+Inf:10"))).toBe(0.5);
    expect(histogramQuantile(0.99, [])).toBeNaN();
  });

  it("matches Prometheus on the recorded cart slowdown, 60 s to 88 s", () => {
    const got = red(reading(60_000), reading(88_000));
    expect(got["/api/cart"]!.p99).toBeCloseTo(Number(value("delta_p99", 88_000)), 6);
    expect(got["/api/cart"]!.rate).toBeCloseTo(20, 0);
    expect(got["/api/cart"]!.errorRatio).toBe(0);
    expect(got["/api/items"]!.rate).toBeCloseTo(40, 0);
  });

  it("matches Prometheus on the recorded search errors, 30 s to 58 s", () => {
    const search = (tMs: number) =>
      Object.fromEntries(
        value("raw_search_requests", tMs)
          .split(",")
          .map((pair) => pair.split(":"))
          .map(([code, count]) => [code, Number(count)]),
      );
    const got = red(
      { at: 30, requests: { "/api/search": search(30_000) }, buckets: {} },
      { at: 58, requests: { "/api/search": search(58_000) }, buckets: {} },
    );
    expect(got["/api/search"]!.errorRatio).toBeCloseTo(
      Number(value("delta_error_ratio", 58_000)),
      6,
    );
  });
});
