import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/jitter/application.yml?raw";
import {
  backoffCapMs,
  uncappedWaitMs,
  waitRangeMs,
  type JitterPolicy,
} from "@/snippets/jitter/jitter";

/**
 * Setter names of Resilience4j's CommonRetryConfigurationProperties.InstanceProperties, which
 * Spring Boot binds `resilience4j.retry.instances.<name>.*` keys to, and the value checks those
 * setters make. Source (tag v2.4.0, f1c3be8e):
 * https://github.com/resilience4j/resilience4j/blob/f1c3be8e79d09c70d457b2f89c3f89d03f1b5720/resilience4j-framework-common/src/main/java/io/github/resilience4j/common/retry/configuration/CommonRetryConfigurationProperties.java
 * (read 2026-12-01). research/verify/jitter/ runs the values through resilience4j-core 2.4.0.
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

/** Spring Boot duration such as "100ms" or "2s", in milliseconds. */
function ms(value: unknown): number {
  const match = /^(\d+)(ms|s)$/.exec(String(value));
  if (!match) throw new Error(`not a duration: ${String(value)}`);
  return Number(match[1]) * (match[2] === "s" ? 1000 : 1);
}

const instance = parse(config).resilience4j.retry.instances.inventory as Record<string, unknown>;
const policy: JitterPolicy = {
  waitDurationMs: ms(instance.waitDuration),
  exponentialBackoffMultiplier: Number(instance.exponentialBackoffMultiplier),
  exponentialMaxWaitDurationMs: ms(instance.exponentialMaxWaitDuration),
  randomizedWaitFactor: Number(instance.randomizedWaitFactor),
};
const maxAttempts = Number(instance.maxAttempts);

describe("jitter application.yml", () => {
  it("uses only Resilience4j retry property names", () => {
    for (const key of Object.keys(instance)) expect(RETRY_INSTANCE_KEYS.has(key), key).toBe(true);
  });

  it("passes the setters' value checks", () => {
    expect(policy.waitDurationMs).toBeGreaterThanOrEqual(0);
    expect(policy.exponentialBackoffMultiplier).toBeGreaterThan(0);
    // setRandomizedWaitFactor rejects values outside [0, 1).
    expect(policy.randomizedWaitFactor).toBeGreaterThanOrEqual(0);
    expect(policy.randomizedWaitFactor).toBeLessThan(1);
  });

  it("turns on both exponential backoff and randomized wait", () => {
    // Only with both flags does Resilience4j build ofExponentialRandomBackoff.
    expect(instance.enableExponentialBackoff).toBe(true);
    expect(instance.enableRandomizedWait).toBe(true);
  });

  it("is the policy the simulation runs (POLICY in catalog/jitter/simulation.ts)", () => {
    expect(policy).toEqual({
      waitDurationMs: 100,
      exponentialBackoffMultiplier: 2,
      exponentialMaxWaitDurationMs: 2000,
      randomizedWaitFactor: 0.5,
    });
  });

  it("keeps every retry's spread below the cap, so the jitter survives", () => {
    const retries = Array.from({ length: maxAttempts - 1 }, (_, i) => i + 1);
    expect(retries.map((n) => backoffCapMs(n, policy))).toEqual([100, 200, 400]);
    for (const n of retries) {
      expect(uncappedWaitMs(n, policy) * (1 + policy.randomizedWaitFactor)).toBeLessThan(
        policy.exponentialMaxWaitDurationMs,
      );
      const [low, high] = waitRangeMs("randomized", n, policy);
      expect(high).toBeGreaterThan(low);
    }
  });
});
