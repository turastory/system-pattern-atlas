import { describe, expect, it } from "vitest";

import config from "@/snippets/retry-storm/service-config.json?raw";

/*
 * Field names (JSON form) and limits of gRPC's service config.
 * Fields: grpc/service_config/service_config.proto in grpc/grpc-proto
 *   https://github.com/grpc/grpc-proto/blob/master/grpc/service_config/service_config.proto
 * Limits: gRFC A6 "gRPC Retry Design", Validation of retryPolicy / retryThrottling
 *   https://github.com/grpc/proposal/blob/master/A6-client-retries.md
 * (both read 2026-11-30). research/verify/retry-storm/ also loads this file into grpc-go.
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
/** Client-side cap on maxAttempts; larger values are treated as 5 (gRFC A6). */
const MAX_ATTEMPTS_CAP = 5;

/** proto3 JSON Duration: seconds with an "s" suffix, e.g. "0.1s". */
const seconds = (duration: unknown) => {
  expect(
    typeof duration === "string" && /^\d+(\.\d{1,9})?s$/.test(duration),
    String(duration),
  ).toBe(true);
  return Number.parseFloat(String(duration));
};

interface ServiceConfig {
  methodConfig: {
    name: { service: string; method?: string }[];
    timeout?: string;
    retryPolicy: Record<string, unknown>;
  }[];
  retryThrottling: Record<string, unknown>;
}

describe("gRPC service-config.json", () => {
  const parsed = JSON.parse(config) as ServiceConfig;

  it("uses only fields of the gRPC ServiceConfig and MethodConfig messages", () => {
    for (const key of Object.keys(parsed)) expect(SERVICE_CONFIG_KEYS.has(key), key).toBe(true);
    for (const method of parsed.methodConfig) {
      for (const key of Object.keys(method)) expect(METHOD_CONFIG_KEYS.has(key), key).toBe(true);
      expect(method.name.length).toBeGreaterThan(0);
      for (const name of method.name) expect(name.service.length).toBeGreaterThan(0);
    }
  });

  it("has a retryPolicy that passes gRFC A6 validation", () => {
    for (const { retryPolicy: policy } of parsed.methodConfig) {
      expect(Object.keys(policy).toSorted()).toEqual(RETRY_POLICY_KEYS.toSorted());
      expect(Number.isInteger(policy.maxAttempts)).toBe(true);
      expect(policy.maxAttempts).toBeGreaterThan(1);
      // Above 5 is not an error, but the client would quietly use 5.
      expect(policy.maxAttempts).toBeLessThanOrEqual(MAX_ATTEMPTS_CAP);
      expect(seconds(policy.initialBackoff)).toBeGreaterThan(0);
      expect(seconds(policy.maxBackoff)).toBeGreaterThan(0);
      expect(seconds(policy.maxBackoff)).toBeGreaterThanOrEqual(seconds(policy.initialBackoff));
      expect(policy.backoffMultiplier).toBeGreaterThan(0);
      const codes = policy.retryableStatusCodes as string[];
      expect(codes.length).toBeGreaterThan(0);
      for (const code of codes) expect(STATUS_CODES.has(code), code).toBe(true);
    }
  });

  it("has retryThrottling within gRFC A6 limits", () => {
    const throttling = parsed.retryThrottling;
    expect(Object.keys(throttling).toSorted()).toEqual(RETRY_THROTTLING_KEYS.toSorted());
    expect(Number.isInteger(throttling.maxTokens)).toBe(true);
    expect(throttling.maxTokens).toBeGreaterThan(0);
    expect(throttling.maxTokens).toBeLessThanOrEqual(1000);
    expect(throttling.tokenRatio).toBeGreaterThan(0);
    // Decimals beyond 3 are ignored; keep the written value the one that applies.
    expect(Math.round(Number(throttling.tokenRatio) * 1000) / 1000).toBe(throttling.tokenRatio);
  });

  it("lets the call deadline cover every attempt with its backoff", () => {
    // gRPC's call deadline (here methodConfig timeout) applies across all attempts.
    for (const method of parsed.methodConfig) {
      const policy = method.retryPolicy;
      const attempts = Number(policy.maxAttempts);
      let worstBackoff = 0;
      for (let retry = 1; retry < attempts; retry += 1) {
        worstBackoff +=
          Math.min(
            seconds(policy.initialBackoff) * Number(policy.backoffMultiplier) ** (retry - 1),
            seconds(policy.maxBackoff),
          ) * 1.2;
      }
      expect(seconds(method.timeout)).toBeGreaterThan(worstBackoff);
    }
  });
});
