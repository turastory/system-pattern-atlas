import { describe, expect, it } from "vitest";

import {
  cachedUntil,
  chooseFailoverRecord,
  ConsecutiveCheck,
  worstCaseMoveMs,
} from "@/snippets/dns-failover/dnsFailover";

describe("dns failover", () => {
  it("answers like Route 53 failover records", () => {
    expect(chooseFailoverRecord(true, false)).toBe("primary");
    expect(chooseFailoverRecord(false, true)).toBe("secondary");
    expect(chooseFailoverRecord(false, false)).toBe("primary");
    expect(chooseFailoverRecord(false)).toBe("secondary");
  });

  it("changes status after the threshold of checks in a row", () => {
    const check = new ConsecutiveCheck(3);
    expect([false, false, true, false, false].map((ok) => check.record(ok))).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(check.record(false)).toBe(false);
    expect([true, true, true].map((ok) => check.record(ok))).toEqual([false, false, true]);
    expect(() => new ConsecutiveCheck(0)).toThrow();
  });

  it("keeps the old answer until the cached copy expires", () => {
    expect(cachedUntil(-4_000, 5, 3_000)).toBe(6_000);
    expect(cachedUntil(-4_000, 30, 3_000)).toBe(26_000);
    expect(cachedUntil(-4_000, 5, 1_000)).toBe(1_000);
    expect(cachedUntil(-4_000, 0, 3_000)).toBe(3_000);
  });

  it("adds detection and one TTL for the worst case", () => {
    expect(worstCaseMoveMs({ intervalS: 30, failureThreshold: 3, ttlS: 60 })).toBe(150_000);
    expect(worstCaseMoveMs({ intervalS: 1, failureThreshold: 3, ttlS: 5 })).toBe(8_000);
  });
});
