import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/circuit-breaker/application.yml?raw";
import { CIRCUIT_BREAKER_INSTANCE_KEYS } from "@/snippets/validators/resilience4j";

describe("circuit breaker application.yml", () => {
  const instances = parse(config).resilience4j.circuitbreaker.instances as Record<
    string,
    Record<string, unknown>
  >;

  it("uses only property names Resilience4j binds", () => {
    for (const [name, properties] of Object.entries(instances)) {
      for (const key of Object.keys(properties)) {
        expect(CIRCUIT_BREAKER_INSTANCE_KEYS.has(key), `${name}.${key}`).toBe(true);
      }
    }
  });

  it("matches the rules the TypeScript and Go examples implement", () => {
    const payment = instances.paymentApi;
    expect(payment?.slidingWindowType).toBe("COUNT_BASED");
    expect(Number(payment?.failureRateThreshold)).toBeGreaterThan(0);
    expect(Number(payment?.minimumNumberOfCalls)).toBeLessThanOrEqual(
      Number(payment?.slidingWindowSize),
    );
  });
});
