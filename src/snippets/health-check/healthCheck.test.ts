import { describe, expect, it } from "vitest";

import {
  ActiveHealthChecker,
  pickable,
  type ProbeResult,
} from "@/snippets/health-check/healthCheck";

const ok: ProbeResult = { kind: "status", status: 200 };
const timeout: ProbeResult = { kind: "timeout" };
const unavailable: ProbeResult = { kind: "status", status: 503 };

describe("active health checker", () => {
  it("becomes healthy on the first passing probe", () => {
    const checker = new ActiveHealthChecker({ unhealthyThreshold: 3, healthyThreshold: 2 });
    expect(checker.isHealthy()).toBe(false);
    expect(checker.record(ok)).toBe(true);
  });

  it("removes a host after unhealthyThreshold timeouts in a row", () => {
    const checker = new ActiveHealthChecker({ unhealthyThreshold: 3, healthyThreshold: 2 });
    checker.record(ok);
    expect(checker.record(timeout)).toBe(true);
    expect(checker.record({ kind: "connect-failure" })).toBe(true);
    expect(checker.record(timeout)).toBe(false);
  });

  it("resets the failure count on a passing probe", () => {
    const checker = new ActiveHealthChecker({ unhealthyThreshold: 3, healthyThreshold: 2 });
    checker.record(ok);
    for (const result of [timeout, ok, timeout, ok, timeout, timeout, ok])
      expect(checker.record(result)).toBe(true);
  });

  it("removes a host at once on an unexpected status, unless it is retriable", () => {
    const strict = new ActiveHealthChecker({ unhealthyThreshold: 3, healthyThreshold: 2 });
    strict.record(ok);
    expect(strict.record(unavailable)).toBe(false);
    const lenient = new ActiveHealthChecker({
      unhealthyThreshold: 3,
      healthyThreshold: 2,
      retriableStatuses: [503],
    });
    lenient.record(ok);
    expect(lenient.record(unavailable)).toBe(true);
    expect(lenient.record(unavailable)).toBe(true);
    expect(lenient.record(unavailable)).toBe(false);
  });

  it("needs healthyThreshold passing probes to bring a removed host back", () => {
    const checker = new ActiveHealthChecker({ unhealthyThreshold: 1, healthyThreshold: 2 });
    checker.record(ok);
    expect(checker.record(timeout)).toBe(false);
    expect(checker.record(ok)).toBe(false);
    expect(checker.record(ok)).toBe(true);
  });
});

describe("panic threshold", () => {
  const hosts = (...healthy: boolean[]) => healthy.map((h, i) => ({ host: i, healthy: h }));

  it("balances only across healthy hosts while enough are healthy", () => {
    expect(pickable(hosts(true, false, true))).toEqual([0, 2]);
  });

  it("balances across all hosts below the threshold", () => {
    expect(pickable(hosts(false, false, true))).toEqual([0, 1, 2]);
    expect(pickable(hosts(false, false, false))).toEqual([0, 1, 2]);
  });

  it("never panics with a threshold of 0", () => {
    expect(pickable(hosts(false, false, false), 0)).toEqual([]);
  });
});
