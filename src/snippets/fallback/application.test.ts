import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/fallback/application.yml?raw";
import { CIRCUIT_BREAKER_INSTANCE_KEYS } from "@/snippets/validators/resilience4j";

/**
 * Setter names of Resilience4j's CommonTimeLimiterConfigurationProperties.InstanceProperties,
 * which Spring Boot binds `resilience4j.timelimiter.instances.<name>.*` keys to.
 * Source: https://github.com/resilience4j/resilience4j/blob/v2.4.0/resilience4j-framework-common/src/main/java/io/github/resilience4j/common/timelimiter/configuration/CommonTimeLimiterConfigurationProperties.java
 * (read 2026-12-03)
 */
const TIME_LIMITER_INSTANCE_KEYS: ReadonlySet<string> = new Set([
  "baseConfig",
  "cancelRunningFuture",
  "eventConsumerBufferSize",
  "timeoutDuration",
]);

type Instances = Record<string, Record<string, unknown>>;

describe("fallback application.yml", () => {
  const doc = parse(config).resilience4j as {
    circuitbreaker: { instances: Instances };
    timelimiter: { instances: Instances };
  };

  it("uses only property names Resilience4j binds", () => {
    for (const [name, properties] of Object.entries(doc.circuitbreaker.instances))
      for (const key of Object.keys(properties))
        expect(CIRCUIT_BREAKER_INSTANCE_KEYS.has(key), `circuitbreaker.${name}.${key}`).toBe(true);
    for (const [name, properties] of Object.entries(doc.timelimiter.instances))
      for (const key of Object.keys(properties))
        expect(TIME_LIMITER_INSTANCE_KEYS.has(key), `timelimiter.${name}.${key}`).toBe(true);
  });

  it("matches the story's breaker and timeout", () => {
    const breaker = doc.circuitbreaker.instances.shipping;
    expect(breaker).toMatchObject({
      slidingWindowSize: 4,
      minimumNumberOfCalls: 4,
      failureRateThreshold: 50,
      waitDurationInOpenState: "2s",
      permittedNumberOfCallsInHalfOpenState: 2,
    });
    expect(doc.timelimiter.instances.shipping?.timeoutDuration).toBe("600ms");
  });

  it("names the same instance in the time limiter and the breaker, as the annotations do", () => {
    expect(Object.keys(doc.timelimiter.instances)).toEqual(
      Object.keys(doc.circuitbreaker.instances),
    );
    expect(config).toContain('fallbackMethod = "estimateFallback"');
  });
});
