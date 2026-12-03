import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/adaptive-throttling/envoy.yaml?raw";
import { rejectProbability } from "@/snippets/adaptive-throttling/adaptiveThrottle";

/*
 * Envoy itself loads this file in research/verify/adaptive-throttling/run.sh (envoy --mode
 * validate, envoyproxy/envoy:v1.36.4). This test checks that the filter's formula with these
 * values is the TypeScript example's with K = 2. Field names and formula: AdmissionControl in
 * https://github.com/envoyproxy/envoy/blob/v1.36.4/api/envoy/extensions/filters/http/admission_control/v3/admission_control.proto
 * (read 2026-12-03).
 */

const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const filters = hcm.http_filters as { name: string; typed_config: Record<string, unknown> }[];
const admission = filters[0]!.typed_config as {
  sampling_window: string;
  sr_threshold: { default_value: { value: number } };
  aggression: { default_value: number };
  max_rejection_probability: { default_value: { value: number } };
};

/** Envoy's formula: max(0, (n - s / sr) / (n + 1)) ^ (1 / aggression), capped. */
function envoyProbability(requests: number, successes: number): number {
  const sr = admission.sr_threshold.default_value.value / 100;
  const aggression = admission.aggression.default_value;
  const p = Math.max(0, (requests - successes / sr) / (requests + 1)) ** (1 / aggression);
  return Math.min(p, admission.max_rejection_probability.default_value.value / 100);
}

describe("adaptive throttling envoy.yaml", () => {
  it("runs admission_control before the router", () => {
    expect(filters.map((f) => f.name)).toEqual([
      "envoy.filters.http.admission_control",
      "envoy.filters.http.router",
    ]);
  });

  it("counts over the book's two minutes", () => {
    expect(admission.sampling_window).toBe("120s");
  });

  it("gives the book's probability with K = 2 below the cap", () => {
    for (const [requests, accepts] of [
      [100, 100],
      [300, 100],
      [600, 120],
      [1000, 400],
    ] as const) {
      expect(envoyProbability(requests, accepts)).toBeCloseTo(
        rejectProbability(requests, accepts, 2),
      );
    }
  });
});
