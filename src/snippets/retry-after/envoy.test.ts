import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { CLIENT } from "@/entities/pattern/catalog/retry-after/simulation";
import config from "@/snippets/retry-after/envoy.yaml?raw";

/*
 * Envoy itself loads this file in research/verify/retry-after/run.sh (envoy --mode validate, then
 * copies run against an upstream answering 429 with Retry-After, envoyproxy/envoy:v1.36.4). This
 * test keeps the file in line with the model the story runs. Field names: RetryPolicy in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/route/v3/route_components.proto
 * (read 2026-12-03).
 */

function ms(duration: string): number {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(duration);
  if (!match) throw new Error(`not a duration: ${duration}`);
  return Math.round(Number(match[1]) * 1000);
}

interface RetryPolicy {
  retry_on: string;
  retriable_status_codes: number[];
  num_retries: number;
  retry_back_off: { base_interval: string; max_interval: string };
  rate_limited_retry_back_off: {
    reset_headers: { name: string; format: string }[];
    max_interval: string;
  };
}

const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const route = hcm.route_config.virtual_hosts[0].routes[0].route as {
  timeout: string;
  retry_policy: RetryPolicy;
};
const retry = route.retry_policy;

describe("retry-after envoy.yaml", () => {
  it("retries 429 and 503 only", () => {
    expect(retry.retry_on).toBe("retriable-status-codes");
    expect(retry.retriable_status_codes).toEqual([429, 503]);
  });

  it("reads Retry-After as seconds", () => {
    expect(retry.rate_limited_retry_back_off.reset_headers).toEqual([
      { name: "retry-after", format: "SECONDS" },
    ]);
  });

  it("uses the same intervals as the story's client", () => {
    expect(ms(retry.retry_back_off.base_interval)).toBe(CLIENT.baseMs);
    expect(ms(retry.retry_back_off.max_interval)).toBe(CLIENT.maxMs);
    expect(ms(retry.rate_limited_retry_back_off.max_interval)).toBe(CLIENT.maxRetryAfterMs);
  });

  it("gives the route time for the longest honoured wait", () => {
    // The route timeout spans every retry; a shorter one returns 504 before the retry is sent
    // (observed on Envoy v1.36.4 with timeout 2s and Retry-After 3).
    // Envoy waits up to 1.5 x the header value.
    expect(ms(route.timeout)).toBeGreaterThanOrEqual(
      1.5 * ms(retry.rate_limited_retry_back_off.max_interval),
    );
  });
});
