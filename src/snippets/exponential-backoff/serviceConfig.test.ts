import { describe, expect, it } from "vitest";

import { delayCurve, type BackoffPolicy } from "@/snippets/exponential-backoff/backoff";
import config from "@/snippets/exponential-backoff/service-config.json?raw";

/*
 * Field names (JSON form) and limits of gRPC's retryPolicy.
 * Fields: grpc/service_config/service_config.proto in grpc/grpc-proto
 *   https://github.com/grpc/grpc-proto/blob/master/grpc/service_config/service_config.proto
 * Limits: gRFC A6 "gRPC Retry Design", Validation of retryPolicy
 *   https://github.com/grpc/proposal/blob/master/A6-client-retries.md
 * (both read 2026-12-01). research/verify/exponential-backoff/ also loads this file into
 * grpc-go and measures the waits between attempts.
 */
const METHOD_CONFIG_KEYS = new Set([
  "name",
  "waitForReady",
  "timeout",
  "maxRequestMessageBytes",
  "maxResponseMessageBytes",
  "retryPolicy",
  "hedgingPolicy",
]);
const RETRY_POLICY_KEYS = [
  "maxAttempts",
  "initialBackoff",
  "maxBackoff",
  "backoffMultiplier",
  "retryableStatusCodes",
];

/** proto3 JSON Duration such as "0.1s", in milliseconds. */
function ms(duration: unknown): number {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(duration));
  if (!match) throw new Error(`not a duration: ${String(duration)}`);
  return Math.round(Number(match[1]) * 1000);
}

const methodConfig = JSON.parse(config).methodConfig[0] as Record<string, unknown>;
const retryPolicy = methodConfig.retryPolicy as Record<string, unknown>;
const policy: BackoffPolicy = {
  maxAttempts: Number(retryPolicy.maxAttempts),
  initialBackoffMs: ms(retryPolicy.initialBackoff),
  maxBackoffMs: ms(retryPolicy.maxBackoff),
  backoffMultiplier: Number(retryPolicy.backoffMultiplier),
};

describe("exponential backoff service-config.json", () => {
  it("uses only gRPC's field names, with every retryPolicy field set", () => {
    for (const key of Object.keys(methodConfig))
      expect(METHOD_CONFIG_KEYS.has(key), key).toBe(true);
    expect(Object.keys(retryPolicy).sort()).toEqual([...RETRY_POLICY_KEYS].sort());
  });

  it("stays within gRFC A6's validation rules", () => {
    expect(Number.isInteger(policy.maxAttempts) && policy.maxAttempts > 1).toBe(true);
    expect(policy.maxAttempts).toBeLessThanOrEqual(5); // larger values are treated as 5
    expect(policy.initialBackoffMs).toBeGreaterThan(0);
    expect(policy.maxBackoffMs).toBeGreaterThan(0);
    expect(policy.backoffMultiplier).toBeGreaterThan(0);
    expect(retryPolicy.retryableStatusCodes).toEqual(["UNAVAILABLE"]);
  });

  it("gives the curve the TypeScript example and the simulation use", () => {
    expect(delayCurve(policy)).toEqual([100, 200, 400, 500]);
  });

  it("fits every wait, at the top of gRPC's jitter, inside the call timeout", () => {
    const longestWaits = delayCurve(policy).reduce((sum, cap) => sum + cap * 1.2, 0);
    expect(longestWaits).toBeLessThan(ms(methodConfig.timeout));
  });
});
