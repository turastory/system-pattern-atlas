import { describe, expect, it } from "vitest";

import { HealthChecker, RequestLimit, routableHosts } from "@/snippets/cascading-failure/cluster";

const config = { timeoutMs: 500, intervalMs: 500, unhealthyThreshold: 2, healthyThreshold: 2 };

describe("HealthChecker", () => {
  it("marks a host unhealthy only after unhealthy_threshold failures in a row", () => {
    const checker = new HealthChecker(config);
    checker.record(600);
    expect(checker.healthy).toBe(true);
    checker.record(100);
    checker.record(null);
    expect(checker.healthy).toBe(true);
    checker.record(501);
    expect(checker.healthy).toBe(false);
  });

  it("brings it back after healthy_threshold passes in a row", () => {
    const checker = new HealthChecker(config);
    checker.record(null);
    checker.record(null);
    checker.record(500);
    checker.record(null);
    checker.record(500);
    expect(checker.healthy).toBe(false);
    checker.record(0);
    expect(checker.healthy).toBe(true);
  });
});

describe("routableHosts", () => {
  it("uses healthy hosts only while enough are healthy", () => {
    expect(routableHosts([true, false, true, true], 50)).toEqual([0, 2, 3]);
    expect(routableHosts([true, false, true, false], 50)).toEqual([0, 2]);
  });

  it("balances over all hosts below the panic threshold", () => {
    expect(routableHosts([true, false, false, false], 50)).toEqual([0, 1, 2, 3]);
    expect(routableHosts([false, false], 50)).toEqual([0, 1]);
  });

  it("never panics at 0%", () => {
    expect(routableHosts([false, false, true, false], 0)).toEqual([2]);
    expect(routableHosts([false, false], 0)).toEqual([]);
  });
});

describe("RequestLimit", () => {
  it("fails the request over max_requests at once", () => {
    const limit = new RequestLimit(2);
    expect(limit.tryAcquire()).toBe(true);
    expect(limit.tryAcquire()).toBe(true);
    expect(limit.tryAcquire()).toBe(false);
    limit.release();
    expect(limit.tryAcquire()).toBe(true);
    expect(limit.active).toBe(2);
  });
});
