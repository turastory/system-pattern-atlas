import { describe, expect, it } from "vitest";

import config from "@/snippets/fallacies-distributed/service-config.json";

/*
 * Field names and rules from grpc/service_config/service_config.proto (MethodConfig, RetryPolicy):
 * https://github.com/grpc/grpc-proto/blob/master/grpc/service_config/service_config.proto
 * The recorded run (research/verify/fallacies-distributed) also parses this file with grpc-go.
 */
const METHOD_KEYS = new Set([
  "name",
  "waitForReady",
  "timeout",
  "maxRequestMessageBytes",
  "maxResponseMessageBytes",
  "retryPolicy",
  "hedgingPolicy",
]);
const RETRY_KEYS = new Set([
  "maxAttempts",
  "initialBackoff",
  "maxBackoff",
  "backoffMultiplier",
  "retryableStatusCodes",
]);
const seconds = (value: string) => {
  expect(value).toMatch(/^\d+(\.\d+)?s$/);
  return Number(value.slice(0, -1));
};

describe("fallacies-distributed service-config.json", () => {
  const [method] = config.methodConfig;

  it("uses only MethodConfig and RetryPolicy fields", () => {
    for (const key of Object.keys(method!)) expect(METHOD_KEYS.has(key), key).toBe(true);
    for (const key of Object.keys(method!.retryPolicy)) expect(RETRY_KEYS.has(key), key).toBe(true);
  });

  it("sets a deadline, so a lost reply cannot leave the call waiting forever", () => {
    expect(seconds(method!.timeout)).toBe(1.5);
  });

  it("retries a few times with exponential backoff, as the proto requires", () => {
    const retry = method!.retryPolicy;
    expect(retry.maxAttempts).toBeGreaterThan(1);
    // Values above 5 are treated as 5.
    expect(retry.maxAttempts).toBeLessThanOrEqual(5);
    expect(seconds(retry.initialBackoff)).toBeGreaterThan(0);
    expect(seconds(retry.maxBackoff)).toBeGreaterThan(0);
    expect(retry.backoffMultiplier).toBeGreaterThan(0);
    expect(retry.retryableStatusCodes.length).toBeGreaterThan(0);
  });

  it("names the method it retries", () => {
    expect(method!.name).toEqual([{ service: "payments.v1.Payments", method: "Charge" }]);
  });
});
