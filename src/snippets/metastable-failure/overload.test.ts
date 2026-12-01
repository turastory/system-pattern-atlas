import { describe, expect, it } from "vitest";

import {
  canRetry,
  Codel,
  ENVOY_RETRY_BUDGET_DEFAULTS,
  FOLLY_CODEL_DEFAULTS,
  retryBudgetLimit,
} from "@/snippets/metastable-failure/overload";

describe("Codel", () => {
  // folly starts the first interval at construction, so the second request already closes it.
  function warm(): Codel {
    const codel = new Codel(FOLLY_CODEL_DEFAULTS, 0);
    codel.shouldDrop(0, 1);
    return codel;
  }

  it("never drops while some request in the last interval waited under the target", () => {
    const codel = warm();
    expect(codel.shouldDrop(50, 2)).toBe(false);
    expect(codel.shouldDrop(3, 20)).toBe(false);
    expect(codel.shouldDrop(80, 60)).toBe(false);
    // Next interval: the minimum was 3 ms, under the 5 ms target, so not overloaded.
    expect(codel.shouldDrop(80, 120)).toBe(false);
    expect(codel.shouldDrop(80, 130)).toBe(false);
    expect(codel.overloadedNow).toBe(false);
  });

  it("drops requests older than 2 x target once a whole interval stayed above target", () => {
    const codel = warm();
    codel.shouldDrop(40, 2);
    expect(codel.shouldDrop(30, 50)).toBe(false);
    // Boundary: the minimum was 30 ms > 5 ms. The first request of the interval only resets.
    expect(codel.shouldDrop(30, 120)).toBe(false);
    expect(codel.overloadedNow).toBe(true);
    expect(codel.shouldDrop(11, 130)).toBe(true);
    expect(codel.shouldDrop(10, 140)).toBe(false);
  });

  it("leaves the overloaded regime after the queue drains", () => {
    const codel = warm();
    codel.shouldDrop(40, 2);
    codel.shouldDrop(30, 50);
    codel.shouldDrop(30, 120);
    expect(codel.shouldDrop(1, 150)).toBe(false);
    expect(codel.shouldDrop(30, 230)).toBe(false);
    expect(codel.overloadedNow).toBe(false);
  });

  it("rejects a target that is not below the interval", () => {
    expect(() => new Codel({ targetDelayMs: 100, intervalMs: 100 }, 0)).toThrow(RangeError);
  });
});

describe("retry budget", () => {
  it("allows budget_percent of active requests, never fewer than min_retry_concurrency", () => {
    expect(retryBudgetLimit(ENVOY_RETRY_BUDGET_DEFAULTS, 100)).toBe(20);
    expect(retryBudgetLimit(ENVOY_RETRY_BUDGET_DEFAULTS, 104)).toBe(20);
    expect(retryBudgetLimit(ENVOY_RETRY_BUDGET_DEFAULTS, 5)).toBe(3);
    expect(retryBudgetLimit({ budgetPercent: 25, minRetryConcurrency: 3 }, 100)).toBe(25);
  });

  it("stops a retry once the retries in flight reach the limit", () => {
    expect(canRetry(ENVOY_RETRY_BUDGET_DEFAULTS, 100, 19)).toBe(true);
    expect(canRetry(ENVOY_RETRY_BUDGET_DEFAULTS, 100, 20)).toBe(false);
    expect(canRetry(ENVOY_RETRY_BUDGET_DEFAULTS, 0, 2)).toBe(true);
    expect(canRetry(ENVOY_RETRY_BUDGET_DEFAULTS, 0, 3)).toBe(false);
  });
});
