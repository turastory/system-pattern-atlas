import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/load-shedding/envoy.yaml?raw";
import { ENVOY_ADAPTIVE_CONCURRENCY } from "@/entities/pattern/catalog/load-shedding/simulation";
import type { GradientControllerConfig } from "@/snippets/load-shedding/loadShedding";

/*
 * Envoy itself loads this file in research/verify/load-shedding/run.sh (envoy --mode validate,
 * envoyproxy/envoy:v1.36.4). This test keeps the file in line with the TypeScript model.
 * Field names: AdaptiveConcurrency in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/extensions/filters/http/adaptive_concurrency/v3/adaptive_concurrency.proto
 * (read 2026-12-01).
 */

/** proto3 JSON Duration, e.g. "0.1s", in milliseconds. */
function ms(duration: unknown): number {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(duration));
  if (!match) throw new Error(`not a duration: ${String(duration)}`);
  return Math.round(Number(match[1]) * 1000);
}

const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const filters = hcm.http_filters as { name: string; typed_config: Record<string, unknown> }[];
const adaptive = filters[0]!.typed_config as {
  gradient_controller_config: {
    sample_aggregate_percentile: { value: number };
    concurrency_limit_params: {
      concurrency_update_interval: string;
      max_concurrency_limit: number;
    };
    min_rtt_calc_params: {
      interval: string;
      jitter: { value: number };
      request_count: number;
      min_concurrency: number;
      buffer: { value: number };
    };
  };
  concurrency_limit_exceeded_status: { code: number };
};
const gradient = adaptive.gradient_controller_config;

const fromYaml: GradientControllerConfig = {
  concurrencyUpdateIntervalMs: ms(gradient.concurrency_limit_params.concurrency_update_interval),
  maxConcurrencyLimit: gradient.concurrency_limit_params.max_concurrency_limit,
  sampleAggregatePercentile: gradient.sample_aggregate_percentile.value,
  minRttIntervalMs: ms(gradient.min_rtt_calc_params.interval),
  requestCount: gradient.min_rtt_calc_params.request_count,
  jitter: gradient.min_rtt_calc_params.jitter.value,
  minConcurrency: gradient.min_rtt_calc_params.min_concurrency,
  buffer: gradient.min_rtt_calc_params.buffer.value,
};

describe("load shedding envoy.yaml", () => {
  it("runs adaptive_concurrency before the router", () => {
    expect(filters.map((f) => f.name)).toEqual([
      "envoy.filters.http.adaptive_concurrency",
      "envoy.filters.http.router",
    ]);
  });

  it("matches the controller the simulation runs", () => {
    expect(fromYaml).toEqual(ENVOY_ADAPTIVE_CONCURRENCY);
  });

  it("answers 503 over the limit", () => {
    expect(adaptive.concurrency_limit_exceeded_status.code).toBe(503);
  });
});
