import { describe, expect, it } from "vitest";

import {
  callWithBudget,
  RatioRetryBudget,
  TokenRetryThrottle,
  type RetryBudget,
} from "@/snippets/retry-budget/budget";

describe("TokenRetryThrottle (gRPC retryThrottling)", () => {
  it("allows 49 retries from a full bucket of 100, then none", () => {
    const throttle = new TokenRetryThrottle({ maxTokens: 100, tokenRatio: 0.1 });
    expect(throttle.retriesAvailable).toBe(49);
    const allowed = Array.from({ length: 60 }, () => throttle.onFailure(true));
    expect(allowed.filter(Boolean).length).toBe(49);
    expect(allowed.indexOf(false)).toBe(49);
    expect(throttle.tokens).toBe(40);
  });

  it("takes a token for the last attempt too, and never goes below 0", () => {
    const throttle = new TokenRetryThrottle({ maxTokens: 10, tokenRatio: 0.1 });
    expect(throttle.onFailure(false)).toBe(false);
    expect(throttle.tokens).toBe(9);
    for (let i = 0; i < 20; i += 1) throttle.onFailure(true);
    expect(throttle.tokens).toBe(0);
  });

  it("needs 10 successes per token with tokenRatio 0.1", () => {
    const throttle = new TokenRetryThrottle({ maxTokens: 10, tokenRatio: 0.1 });
    for (let i = 0; i < 5; i += 1) throttle.onFailure(true); // 5 tokens: at the threshold
    expect(throttle.retriesAvailable).toBe(0);
    for (let i = 0; i < 10; i += 1) throttle.onSuccess();
    expect(throttle.tokens).toBeCloseTo(6, 9);
    expect(throttle.onFailure(true)).toBe(false); // 5 left: not above 5
    for (let i = 0; i < 20; i += 1) throttle.onSuccess();
    expect(throttle.onFailure(true)).toBe(true); // 7 -> 6
  });

  it("ignores tokenRatio decimals beyond 3, as gRFC A6 says (grpc-go v1.85.0 keeps them)", () => {
    expect(new TokenRetryThrottle({ maxTokens: 10, tokenRatio: 0.5466 }).tokenRatio).toBe(0.546);
  });
});

describe("RatioRetryBudget (Finagle RetryBudget)", () => {
  it("starts with the reserve: minRetriesPerSec * ttl", () => {
    const budget = new RatioRetryBudget(
      { ttlMs: 10_000, minRetriesPerSec: 10, percentCanRetry: 0.2 },
      () => 0,
    );
    expect(budget.retriesAvailable).toBe(100);
  });

  it("allows one retry per 1 / percentCanRetry calls without a reserve", () => {
    const budget = new RatioRetryBudget(
      { ttlMs: 10_000, minRetriesPerSec: 0, percentCanRetry: 0.2 },
      () => 0,
    );
    expect(budget.onFailure(true)).toBe(false);
    for (let i = 0; i < 10; i += 1) budget.onCall();
    expect(budget.retriesAvailable).toBe(2);
    expect([budget.onFailure(true), budget.onFailure(true), budget.onFailure(true)]).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("does not withdraw when the policy has no attempts left", () => {
    const budget = new RatioRetryBudget(
      { ttlMs: 10_000, minRetriesPerSec: 1, percentCanRetry: 0.2 },
      () => 0,
    );
    expect(budget.onFailure(false)).toBe(false);
    expect(budget.retriesAvailable).toBe(10);
  });

  it("forgets deposits after about ttl", () => {
    let now = 0;
    const budget = new RatioRetryBudget(
      { ttlMs: 10_000, minRetriesPerSec: 0, percentCanRetry: 0.5 },
      () => now,
    );
    for (let i = 0; i < 10; i += 1) budget.onCall();
    expect(budget.retriesAvailable).toBe(5);
    now = 9_999;
    expect(budget.retriesAvailable).toBe(5);
    now = 10_000;
    expect(budget.retriesAvailable).toBe(0);
  });
});

describe("callWithBudget", () => {
  const failing = () => Promise.reject(new Error("unavailable"));

  it("stops retrying when the budget refuses, before maxAttempts", async () => {
    const throttle = new TokenRetryThrottle({ maxTokens: 4, tokenRatio: 0.1 });
    let attempts = 0;
    await expect(
      callWithBudget(
        () => {
          attempts += 1;
          return failing();
        },
        { maxAttempts: 5, budget: throttle, isRetryable: () => true, sleep: async () => {} },
      ),
    ).rejects.toThrow("unavailable");
    // 4 -> 3 (retry), 3 -> 2 (2 is not above 2): two attempts.
    expect(attempts).toBe(2);
  });

  it("credits the budget on success and deposits per call", async () => {
    const events: string[] = [];
    const budget: RetryBudget = {
      onCall: () => events.push("call"),
      onSuccess: () => events.push("success"),
      onFailure: (left) => (events.push(`failure:${left}`), left),
      retriesAvailable: 1,
    };
    const result = await callWithBudget(
      (attempt) => (attempt === 1 ? failing() : Promise.resolve("ok")),
      { maxAttempts: 3, budget, isRetryable: () => true, sleep: async () => {} },
    );
    expect(result).toBe("ok");
    expect(events).toEqual(["call", "failure:true", "success"]);
  });

  it("does not consult the budget for errors that are not retryable", async () => {
    const throttle = new TokenRetryThrottle({ maxTokens: 10, tokenRatio: 0.1 });
    await expect(
      callWithBudget(() => Promise.reject(new Error("invalid")), {
        maxAttempts: 3,
        budget: throttle,
        isRetryable: () => false,
      }),
    ).rejects.toThrow("invalid");
    expect(throttle.tokens).toBe(10);
  });
});
