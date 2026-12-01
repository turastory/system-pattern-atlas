import { describe, expect, it } from "vitest";

import config from "@/snippets/retry-budget/service-config.json?raw";
import { TokenRetryThrottle } from "@/snippets/retry-budget/budget";

/*
 * Field names (JSON form) and limits of gRPC's service config.
 * Fields: grpc/service_config/service_config.proto in grpc/grpc-proto
 *   https://github.com/grpc/grpc-proto/blob/master/grpc/service_config/service_config.proto
 * Limits: gRFC A6 "gRPC Retry Design", Validation of retryPolicy / retryThrottling
 *   https://github.com/grpc/proposal/blob/master/A6-client-retries.md
 * (both read 2026-12-01). research/verify/retry-budget/ also loads this file into grpc-go
 * v1.85.0 and counts the attempts a failing server receives.
 */
const SERVICE_CONFIG_KEYS = new Set([
  "loadBalancingPolicy",
  "loadBalancingConfig",
  "methodConfig",
  "retryThrottling",
  "healthCheckConfig",
  "connectionScaling",
]);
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
const RETRY_THROTTLING_KEYS = ["maxTokens", "tokenRatio"];
const STATUS_CODES = new Set([
  "CANCELLED",
  "UNKNOWN",
  "INVALID_ARGUMENT",
  "DEADLINE_EXCEEDED",
  "NOT_FOUND",
  "ALREADY_EXISTS",
  "PERMISSION_DENIED",
  "RESOURCE_EXHAUSTED",
  "FAILED_PRECONDITION",
  "ABORTED",
  "OUT_OF_RANGE",
  "UNIMPLEMENTED",
  "INTERNAL",
  "UNAVAILABLE",
  "DATA_LOSS",
  "UNAUTHENTICATED",
]);

interface ServiceConfig {
  methodConfig: {
    name: { service: string }[];
    timeout: string;
    retryPolicy: Record<string, unknown>;
  }[];
  retryThrottling: { maxTokens: number; tokenRatio: number };
}

const parsed = JSON.parse(config) as ServiceConfig;
const retryPolicy = parsed.methodConfig[0]?.retryPolicy as Record<string, unknown>;

describe("retry budget service-config.json", () => {
  it("uses only gRPC service config field names", () => {
    for (const key of Object.keys(parsed)) expect(SERVICE_CONFIG_KEYS.has(key), key).toBe(true);
    for (const method of parsed.methodConfig)
      for (const key of Object.keys(method)) expect(METHOD_CONFIG_KEYS.has(key), key).toBe(true);
    expect(Object.keys(retryPolicy).toSorted()).toEqual(RETRY_POLICY_KEYS.toSorted());
    expect(Object.keys(parsed.retryThrottling).toSorted()).toEqual(
      RETRY_THROTTLING_KEYS.toSorted(),
    );
    for (const code of retryPolicy.retryableStatusCodes as string[])
      expect(STATUS_CODES.has(code), code).toBe(true);
  });

  it("has retryThrottling within gRFC A6 limits", () => {
    const { maxTokens, tokenRatio } = parsed.retryThrottling;
    expect(Number.isInteger(maxTokens) && maxTokens > 0 && maxTokens <= 1000).toBe(true);
    expect(tokenRatio).toBeGreaterThan(0);
    // gRFC A6 ignores decimals beyond 3, but grpc-go v1.85.0 uses the value as written
    // (service_config.go checks only tokenRatio > 0). At most 3 decimals keeps both the same.
    expect(Math.round(tokenRatio * 1000) / 1000).toBe(tokenRatio);
  });

  it("is the budget the simulation runs (SERVICE_CONFIG in catalog/retry-budget/simulation.ts)", () => {
    expect(parsed.retryThrottling).toEqual({ maxTokens: 100, tokenRatio: 0.1 });
    expect(retryPolicy.maxAttempts).toBe(3);
  });

  it("allows 49 retries from a full bucket, then about one per 10 successful calls", () => {
    const throttle = new TokenRetryThrottle(parsed.retryThrottling);
    expect(throttle.retriesAvailable).toBe(49);
    // A6: throttling starts when the failure ratio passes about tokenRatio.
    expect(throttle.tokenRatio / (1 + throttle.tokenRatio)).toBeCloseTo(0.0909, 4);
  });
});
