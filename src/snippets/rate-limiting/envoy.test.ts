import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/rate-limiting/envoy.yaml?raw";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/rate-limiting/simulation";
import { TokenBucket, type TokenBucketConfig } from "@/snippets/rate-limiting/rateLimit";

/*
 * Envoy itself loads this file in research/verify/rate-limiting/run.sh (envoy --mode validate,
 * then a burst test against a copy, envoyproxy/envoy:v1.36.4). This test keeps the file in line
 * with the TypeScript model. Field names: LocalRateLimit in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/extensions/filters/http/local_ratelimit/v3/local_rate_limit.proto
 * and TokenBucket in https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/type/v3/token_bucket.proto
 * (read 2026-12-01).
 */

interface YamlBucket {
  max_tokens: number;
  tokens_per_fill: number;
  fill_interval: string;
}

function ms(duration: string): number {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(duration);
  if (!match) throw new Error(`not a duration: ${duration}`);
  return Math.round(Number(match[1]) * 1000);
}

function bucket(yaml: YamlBucket): TokenBucketConfig {
  return {
    maxTokens: yaml.max_tokens,
    tokensPerFill: yaml.tokens_per_fill,
    fillIntervalMs: ms(yaml.fill_interval),
  };
}

const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const filter = hcm.http_filters[0];
const limit = filter.typed_config as {
  token_bucket: YamlBucket;
  filter_enabled: { default_value: { numerator: number; denominator: string } };
  filter_enforced: { default_value: { numerator: number; denominator: string } };
  rate_limits: {
    actions: { request_headers: { header_name: string; descriptor_key: string } }[];
  }[];
  descriptors: { entries: { key: string; value?: string }[]; token_bucket: YamlBucket }[];
  response_headers_to_add: { header: { key: string; value: string } }[];
};

describe("rate limiting envoy.yaml", () => {
  it("runs local_ratelimit before the router", () => {
    expect(hcm.http_filters.map((f: { name: string }) => f.name)).toEqual([
      "envoy.filters.http.local_ratelimit",
      "envoy.filters.http.router",
    ]);
  });

  it("enables and enforces it for every request (both default to 0%)", () => {
    for (const fraction of [limit.filter_enabled, limit.filter_enforced]) {
      expect(fraction.default_value).toEqual({ numerator: 100, denominator: "HUNDRED" });
    }
  });

  it("keys a wildcard descriptor by the header the rate_limits action reads", () => {
    const action = limit.rate_limits[0]!.actions[0]!.request_headers;
    const [descriptor] = limit.descriptors;
    expect(descriptor?.entries).toEqual([{ key: action.descriptor_key }]);
  });

  it("gives each client the bucket the simulation runs", () => {
    expect(bucket(limit.descriptors[0]!.token_bucket)).toEqual(THUMBNAIL_SCENARIO.base.tokenBucket);
  });

  it("keeps fill_interval at 50 ms or more and descriptor intervals a multiple of the default", () => {
    const base = ms(limit.token_bucket.fill_interval);
    expect(base).toBeGreaterThanOrEqual(50);
    for (const { token_bucket } of limit.descriptors) {
      expect(ms(token_bucket.fill_interval) % base).toBe(0);
    }
  });

  it("sends a Retry-After no shorter than the wait for the next token", () => {
    const retryAfter = limit.response_headers_to_add.find((h) => h.header.key === "retry-after");
    const client = new TokenBucket(bucket(limit.descriptors[0]!.token_bucket), 0);
    for (let i = 0; i < 10; i += 1) client.tryAcquire(0);
    const { retryAfterMs } = client.tryAcquire(0);
    expect(Number(retryAfter?.header.value) * 1000).toBeGreaterThanOrEqual(retryAfterMs);
  });
});
