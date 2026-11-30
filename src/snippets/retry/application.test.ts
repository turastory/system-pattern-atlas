import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/retry/application.yml?raw";
import type { RetryConfig } from "@/snippets/retry/retry";
import { CIRCUIT_BREAKER_INSTANCE_KEYS } from "@/snippets/validators/resilience4j";

/**
 * Setter names of Resilience4j's CommonRetryConfigurationProperties.InstanceProperties, which
 * Spring Boot binds `resilience4j.retry.instances.<name>.*` keys to.
 * Source (v2.4.0 era master, aa9aacb8): https://github.com/resilience4j/resilience4j/blob/aa9aacb8cb5333f2dee2590ff07f05f2c942d602/resilience4j-framework-common/src/main/java/io/github/resilience4j/common/retry/configuration/CommonRetryConfigurationProperties.java
 * (read 2026-12-01). There is no key for a total time across attempts.
 */
const RETRY_INSTANCE_KEYS: ReadonlySet<string> = new Set([
  "baseConfig",
  "consumeResultBeforeRetryAttempt",
  "enableExponentialBackoff",
  "enableRandomizedWait",
  "eventConsumerBufferSize",
  "exponentialBackoffMultiplier",
  "exponentialMaxWaitDuration",
  "failAfterMaxAttempts",
  "ignoreExceptions",
  "intervalBiFunction",
  "maxAttempts",
  "randomizedWaitFactor",
  "resultPredicate",
  "retryExceptionPredicate",
  "retryExceptions",
  "waitDuration",
]);

/** Spring Boot duration such as "100ms" or "10s", in milliseconds. */
function ms(value: unknown): number {
  const match = /^(\d+)(ms|s)$/.exec(String(value));
  if (!match) throw new Error(`not a duration: ${String(value)}`);
  return Number(match[1]) * (match[2] === "s" ? 1000 : 1);
}

type Instances = Record<string, Record<string, unknown>>;
const doc = parse(config).resilience4j as {
  retry: { instances: Instances };
  circuitbreaker: { instances: Instances };
};
const retry = doc.retry.instances.inventory ?? {};
const breaker = doc.circuitbreaker.instances.inventory ?? {};

describe("retry application.yml", () => {
  it("uses only property names Resilience4j binds", () => {
    for (const key of Object.keys(retry)) {
      expect(RETRY_INSTANCE_KEYS.has(key), `retry.${key}`).toBe(true);
    }
    for (const key of Object.keys(breaker)) {
      expect(CIRCUIT_BREAKER_INSTANCE_KEYS.has(key), `circuitbreaker.${key}`).toBe(true);
    }
  });

  it("matches the simulation's retry settings", () => {
    const fromYaml: Omit<RetryConfig, "timeoutMs"> = {
      maxAttempts: Number(retry.maxAttempts),
      waitDurationMs: ms(retry.waitDuration),
    };
    expect(fromYaml).toEqual({ maxAttempts: 3, waitDurationMs: 100 });
  });

  it("does not retry 4xx or calls the open breaker rejected", () => {
    expect(retry.ignoreExceptions).toContain(
      "io.github.resilience4j.circuitbreaker.CallNotPermittedException",
    );
    expect(retry.ignoreExceptions).toContain(
      "org.springframework.web.client.HttpClientErrorException",
    );
  });

  it("retries the same failures the breaker records", () => {
    expect(breaker.recordExceptions).toEqual(retry.retryExceptions);
    expect(ms(breaker.waitDurationInOpenState)).toBeGreaterThan(0);
  });
});
