import { describe, expect, it } from "vitest";

import {
  parseRetryAfter,
  retryAfterHeader,
  retryDelay,
  SlotPlanner,
  type ClientPolicy,
} from "@/snippets/retry-after/retryAfter";

const policy: ClientPolicy = {
  baseMs: 250,
  maxMs: 2000,
  maxRetryAfterMs: 20_000,
  retryAfterJitter: 0,
};

describe("parseRetryAfter", () => {
  const now = Date.parse("Fri, 31 Dec 1999 23:57:59 GMT");

  it("reads delay-seconds (RFC 9110: 120 is 2 minutes)", () => {
    expect(parseRetryAfter("120", now)).toBe(120_000);
    expect(parseRetryAfter(" 0 ", now)).toBe(0);
  });

  it("reads an IMF-fixdate against the client's clock", () => {
    expect(parseRetryAfter("Fri, 31 Dec 1999 23:59:59 GMT", now)).toBe(120_000);
    expect(parseRetryAfter("Fri, 31 Dec 1999 23:00:00 GMT", now)).toBe(0);
  });

  it("ignores what doesn't parse", () => {
    expect(parseRetryAfter(undefined, now)).toBeUndefined();
    expect(parseRetryAfter("-1", now)).toBeUndefined();
    expect(parseRetryAfter("1.5", now)).toBeUndefined();
    expect(parseRetryAfter("soon", now)).toBeUndefined();
  });
});

describe("retryAfterHeader", () => {
  it("rounds up to whole seconds", () => {
    expect(retryAfterHeader(2001)).toBe("3");
    expect(retryAfterHeader(3000)).toBe("3");
    expect(retryAfterHeader(-5)).toBe("0");
  });
});

describe("retryDelay", () => {
  it("waits what the header says", () => {
    expect(retryDelay(policy, 0, 3000)).toEqual({ ms: 3000, from: "retry-after" });
  });

  it("falls back to exponential back-off without a header", () => {
    expect([0, 1, 2, 3, 4].map((retry) => retryDelay(policy, retry, undefined).ms)).toEqual([
      250, 500, 1000, 2000, 2000,
    ]);
  });

  it("discards a header longer than maxRetryAfterMs, like Envoy", () => {
    expect(retryDelay(policy, 0, 60_000)).toEqual({ ms: 250, from: "backoff" });
  });

  it("with jitter 0.5 waits in [value, 1.5 x value)", () => {
    const jittered = { ...policy, retryAfterJitter: 0.5 };
    expect(retryDelay(jittered, 0, 3000, () => 0).ms).toBe(3000);
    expect(retryDelay(jittered, 0, 3000, () => 0.999).ms).toBeCloseTo(4498.5);
  });
});

describe("SlotPlanner", () => {
  it("books at most perSecond comebacks per second, from openAtMs on", () => {
    const planner = new SlotPlanner(3000, 5);
    const seconds = Array.from({ length: 12 }, (_, i) => planner.assign(i * 10));
    expect(seconds).toEqual([3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5]);
  });

  it("never sends a client back before openAtMs", () => {
    const planner = new SlotPlanner(3000, 5);
    expect(planner.assign(900) * 1000 + 900).toBeGreaterThanOrEqual(3000);
  });
});
