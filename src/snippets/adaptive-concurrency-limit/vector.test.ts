import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/adaptive-concurrency-limit/vector.yaml?raw";

/*
 * Vector itself loads this file in research/verify/adaptive-concurrency-limit/run.sh
 * (vector validate, timberio/vector:0.63.0-debian). This test checks the adaptive_concurrency
 * keys and ranges against the HTTP sink reference (read 2026-12-03):
 * https://vector.dev/docs/reference/configuration/sinks/http/
 * decrease_ratio and ewma_alpha: greater than 0 and less than 1; rtt_deviation_scale: 0 or more;
 * concurrency: "adaptive", "none" or a positive integer.
 */

const DOCUMENTED = [
  "decrease_ratio",
  "ewma_alpha",
  "initial_concurrency",
  "max_concurrency_limit",
  "rtt_deviation_scale",
];

const doc = parse(config) as {
  sinks: Record<
    string,
    {
      type: string;
      request: { concurrency: unknown; adaptive_concurrency: Record<string, number> };
    }
  >;
};
const sink = Object.values(doc.sinks)[0]!;
const arc = sink.request.adaptive_concurrency;

describe("adaptive concurrency vector.yaml", () => {
  it("turns on Adaptive Request Concurrency on an HTTP sink", () => {
    expect(sink.type).toBe("http");
    expect(sink.request.concurrency).toBe("adaptive");
  });

  it("uses only documented adaptive_concurrency keys, within their ranges", () => {
    expect(Object.keys(arc).filter((key) => !DOCUMENTED.includes(key))).toEqual([]);
    for (const key of ["decrease_ratio", "ewma_alpha"]) {
      expect(arc[key]).toBeGreaterThan(0);
      expect(arc[key]).toBeLessThan(1);
    }
    expect(arc.rtt_deviation_scale).toBeGreaterThanOrEqual(0);
    expect(arc.initial_concurrency).toBeLessThanOrEqual(arc.max_concurrency_limit!);
  });

  it("backs off by the same ratio as AIMDLimit's default in the TypeScript example", () => {
    expect(arc.decrease_ratio).toBe(0.9);
  });
});
