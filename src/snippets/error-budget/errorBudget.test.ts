import { describe, expect, it } from "vitest";

import {
  allowed,
  consumed,
  downtimeMinutes,
  exhaustedAt,
  isReleaseAllowed,
  ledgers,
  needsPostmortem,
} from "@/snippets/error-budget/errorBudget";

describe("error-budget errorBudget.ts", () => {
  it("turns an objective into a budget", () => {
    expect(allowed(0.999, 3_000_000)).toBe(3_000);
    expect(downtimeMinutes(0.999, 30)).toBe(43.2);
    expect(downtimeMinutes(0.99, 30)).toBe(432);
    expect(downtimeMinutes(0.9999, 365)).toBe(52.56);
    expect(allowed(0.9999, 2_500_000)).toBe(250);
    // Google Cloud's example: 85% of 60,480 requests in a week.
    expect(allowed(0.85, 60_480)).toBe(9_072);
  });

  it("freezes features, not fixes, once the budget is spent", () => {
    const within = { objective: 0.99, eligible: 28_000, bad: 240 };
    const spent = { ...within, bad: 300 };
    expect(consumed(within)).toBeCloseTo(240 / 280, 12);
    expect(isReleaseAllowed(within, "feature")).toBe(true);
    expect(isReleaseAllowed(spent, "feature")).toBe(false);
    expect(isReleaseAllowed(spent, "p0-fix")).toBe(true);
    expect(isReleaseAllowed(spent, "security-fix")).toBe(true);
    expect(needsPostmortem(within, 56)).toBe(false);
    expect(needsPostmortem(within, 57)).toBe(true);
  });

  it("weighs a quiet and a busy outage the same in windows, not in requests", () => {
    const quiet = { requests: 40, bad: 40 };
    const busy = { requests: 200, bad: 200 };
    const ok = (requests: number) => ({ requests, bad: 0 });
    const a = ledgers([ok(40), quiet, ok(40)], 0.99);
    const b = ledgers([ok(200), busy, ok(200)], 0.99);
    expect([a.windows.bad, b.windows.bad]).toEqual([1, 1]);
    expect([a.requests.bad, b.requests.bad]).toEqual([40, 200]);
    // 2% of 200 is 4 failures: a bad window, though it cost only 4 requests.
    expect(ledgers([{ requests: 200, bad: 4 }], 0.99).windows.bad).toBe(1);
  });

  it("finds when the budget ran out", () => {
    expect(exhaustedAt([0, 40, 0, 200, 50], 280)).toBe(4);
    expect(exhaustedAt([10, 10], 280)).toBe(-1);
  });
});
