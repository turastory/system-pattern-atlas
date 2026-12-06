import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  endMs,
  simulate,
  sortedLatencies,
  stats,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/percentiles/simulation";

describe("percentiles model", () => {
  const run = simulate(BASE_PARAMS, 1);

  it("sends 100 requests a second for 6 s, 30 of them into the 300 ms pause", () => {
    expect(run.requests).toHaveLength(600);
    expect(run.requests.filter((request) => request.isStalled)).toHaveLength(30);
  });

  it("makes a request that arrives in the pause wait for its end", () => {
    const first = run.requests.find((request) => request.isStalled)!;
    expect(first.atMs).toBe(3600);
    expect(first.latencyMs).toBeGreaterThanOrEqual(301);
    expect(first.latencyMs).toBeLessThanOrEqual(304);
  });

  it("pins the golden numbers: mean 10.2, p50 2.6, p99 242.5, max 302.7 ms", () => {
    const all = stats(run)!;
    expect(Math.round(all.meanMs * 10) / 10).toBe(10.2);
    expect(all.p50Ms).toBe(2.6);
    expect(all.p90Ms).toBe(3.9);
    expect(all.p99Ms).toBe(242.5);
    expect(all.maxMs).toBe(302.7);
  });

  it("keeps p99 at the floor until the pause is answered (the thumbnail's jump)", () => {
    expect(stats(run, 3600)!.p99Ms).toBeLessThanOrEqual(4);
    expect(stats(run, 4000)!.p99Ms).toBeGreaterThan(200);
    expect(stats(run, 4000)!.meanMs).toBeLessThan(20);
  });

  it("sorts latencies and ends when the last request is answered", () => {
    const sorted = sortedLatencies(run);
    expect(sorted[0]).toBeLessThanOrEqual(sorted.at(-1)!);
    expect(endMs(run)).toBeGreaterThan(5990);
    expect(THUMBNAIL_SCENARIO.params).toBe(BASE_PARAMS);
  });
});
