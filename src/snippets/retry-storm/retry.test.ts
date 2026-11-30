import { describe, expect, it } from "vitest";

import {
  backoffDelayMs,
  callWithRetry,
  nextRetryDelayMs,
  RetryThrottle,
  type RetryPolicy,
} from "@/snippets/retry-storm/retry";

const policy: RetryPolicy = {
  maxAttempts: 4,
  initialBackoffMs: 100,
  maxBackoffMs: 1000,
  backoffMultiplier: 2,
};

class Unavailable extends Error {}
const isRetryable = (error: unknown) => error instanceof Unavailable;

describe("backoffDelayMs", () => {
  it("draws from zero up to a cap that doubles and stops at maxBackoffMs", () => {
    const top = () => 0.999_999;
    expect(backoffDelayMs(1, policy, top)).toBeCloseTo(100);
    expect(backoffDelayMs(2, policy, top)).toBeCloseTo(200);
    expect(backoffDelayMs(4, policy, top)).toBeCloseTo(800);
    expect(backoffDelayMs(5, policy, top)).toBeCloseTo(1000);
    expect(backoffDelayMs(9, policy, () => 0)).toBe(0);
  });
});

describe("RetryThrottle", () => {
  it("allows retries only while tokens stay above half of maxTokens", () => {
    const throttle = new RetryThrottle({ maxTokens: 10, tokenRatio: 0.1 });
    const allowed = Array.from({ length: 6 }, () => throttle.recordFailure());
    // 9, 8, 7, 6 are above 5; 5 is not.
    expect(allowed).toEqual([true, true, true, true, false, false]);
    expect(throttle.tokens).toBe(4);
  });

  it("earns tokens back from successes, capped at maxTokens", () => {
    const throttle = new RetryThrottle({ maxTokens: 10, tokenRatio: 0.5 });
    for (let index = 0; index < 6; index += 1) throttle.recordFailure();
    expect(throttle.tokens).toBe(4);
    throttle.recordSuccess();
    throttle.recordSuccess();
    throttle.recordSuccess();
    expect(throttle.tokens).toBe(5.5);
    expect(throttle.recordFailure()).toBe(false); // 4.5 is not above 5
    for (let index = 0; index < 100; index += 1) throttle.recordSuccess();
    expect(throttle.tokens).toBe(10);
  });

  it("ignores tokenRatio decimals beyond 3 like gRPC and never goes below zero", () => {
    const throttle = new RetryThrottle({ maxTokens: 2, tokenRatio: 0.5466 });
    for (let index = 0; index < 5; index += 1) throttle.recordFailure();
    expect(throttle.tokens).toBe(0);
    throttle.recordSuccess();
    expect(throttle.tokens).toBeCloseTo(0.546, 10);
  });

  it("bounds retries by maxTokens / 2 plus tokenRatio per successful call", () => {
    const throttle = new RetryThrottle({ maxTokens: 100, tokenRatio: 0.1 });
    let retries = 0;
    let successes = 0;
    // A dependency that fails 9 attempts in 10.
    for (let attempt = 0; attempt < 10_000; attempt += 1) {
      if (attempt % 10 === 0) {
        throttle.recordSuccess();
        successes += 1;
      } else if (throttle.recordFailure()) retries += 1;
    }
    expect(retries).toBeLessThanOrEqual(100 / 2 + 0.1 * successes);
    // Failures outpace what successes earn back, so only the first half of the bucket retried.
    expect(retries).toBe(50);
  });
});

describe("nextRetryDelayMs", () => {
  it("stops at maxAttempts", () => {
    expect(nextRetryDelayMs(1, policy, undefined, () => 0.5)).toBe(50);
    expect(nextRetryDelayMs(3, policy, undefined, () => 0.5)).toBe(200);
    expect(nextRetryDelayMs(4, policy, undefined, () => 0.5)).toBeNull();
  });

  it("takes a token for the last failed attempt too", () => {
    const throttle = new RetryThrottle({ maxTokens: 10, tokenRatio: 0.1 });
    expect(nextRetryDelayMs(4, policy, throttle)).toBeNull();
    expect(throttle.tokens).toBe(9);
  });
});

describe("callWithRetry", () => {
  it("retries retryable errors with backoff and returns the first success", async () => {
    const sleeps: number[] = [];
    let calls = 0;
    const result = await callWithRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw new Unavailable();
        return "ok";
      },
      { policy, isRetryable, sleep: async (ms) => void sleeps.push(ms), random: () => 1 },
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(sleeps).toEqual([100, 200]);
  });

  it("gives up after maxAttempts", async () => {
    let calls = 0;
    const failing = () => {
      calls += 1;
      return Promise.reject(new Unavailable());
    };
    await expect(
      callWithRetry(failing, { policy, isRetryable, sleep: async () => {} }),
    ).rejects.toBeInstanceOf(Unavailable);
    expect(calls).toBe(4);
  });

  it("does not retry errors that are not retryable", async () => {
    let calls = 0;
    const failing = () => {
      calls += 1;
      return Promise.reject(new Error("invalid argument"));
    };
    await expect(callWithRetry(failing, { policy, isRetryable })).rejects.toThrow(
      "invalid argument",
    );
    expect(calls).toBe(1);
  });

  it("fails without retrying once the shared budget is spent", async () => {
    const throttle = new RetryThrottle({ maxTokens: 4, tokenRatio: 0.1 });
    let calls = 0;
    const failing = () => {
      calls += 1;
      return Promise.reject(new Unavailable());
    };
    const options = { policy, throttle, isRetryable, sleep: async () => {} };
    await expect(callWithRetry(failing, options)).rejects.toBeInstanceOf(Unavailable);
    // Tokens 4 -> 3 (retry), 2 (not above 2: stop).
    expect(calls).toBe(2);
    await expect(callWithRetry(failing, options)).rejects.toBeInstanceOf(Unavailable);
    expect(calls).toBe(3); // no retry at all now
  });
});
