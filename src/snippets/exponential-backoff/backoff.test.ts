import { describe, expect, it } from "vitest";

import {
  backoffCapMs,
  backoffDelayMs,
  callWithBackoff,
  delayCurve,
  retryReachingCap,
  type BackoffPolicy,
} from "@/snippets/exponential-backoff/backoff";

const policy: BackoffPolicy = {
  maxAttempts: 5,
  initialBackoffMs: 100,
  maxBackoffMs: 500,
  backoffMultiplier: 2,
};

describe("backoff curve", () => {
  it("doubles from initialBackoff and stops at maxBackoff", () => {
    expect(delayCurve(policy)).toEqual([100, 200, 400, 500]);
    expect(retryReachingCap(policy)).toBe(4);
  });

  it("is a fixed wait with backoffMultiplier 1", () => {
    expect(delayCurve({ ...policy, backoffMultiplier: 1 })).toEqual([100, 100, 100, 100]);
  });

  it("grows past 100 s after ten doublings without a real cap", () => {
    expect(backoffCapMs(11, { ...policy, maxBackoffMs: Infinity })).toBe(102_400);
  });

  it("never reaches a cap the attempts cannot get to", () => {
    expect(retryReachingCap({ ...policy, maxBackoffMs: 10_000 })).toBeNull();
  });
});

describe("gRPC jitter", () => {
  it("multiplies the cap by a factor in [0.8, 1.2)", () => {
    expect(backoffDelayMs(1, policy, "grpc", () => 0)).toBe(80);
    expect(backoffDelayMs(4, policy, "grpc", () => 0.999)).toBeCloseTo(599.8, 1);
    expect(backoffDelayMs(3, policy, "none", () => 0)).toBe(400);
  });
});

describe("callWithBackoff", () => {
  it("waits the curve between attempts and stops at maxAttempts", async () => {
    const waits: number[] = [];
    let calls = 0;
    await expect(
      callWithBackoff(
        () => {
          calls += 1;
          return Promise.reject(new Error("unavailable"));
        },
        {
          policy,
          isRetryable: () => true,
          jitter: "none",
          sleep: async (ms) => {
            waits.push(ms);
          },
        },
      ),
    ).rejects.toThrow("unavailable");
    expect(calls).toBe(5);
    expect(waits).toEqual([100, 200, 400, 500]);
  });

  it("does not wait for errors that are not retryable", async () => {
    const waits: number[] = [];
    await expect(
      callWithBackoff(() => Promise.reject(new Error("invalid")), {
        policy,
        isRetryable: () => false,
        sleep: async (ms) => {
          waits.push(ms);
        },
      }),
    ).rejects.toThrow("invalid");
    expect(waits).toEqual([]);
  });

  it("returns as soon as an attempt succeeds", async () => {
    const result = await callWithBackoff(
      (attempt) =>
        attempt < 3 ? Promise.reject(new Error("unavailable")) : Promise.resolve(attempt),
      { policy, isRetryable: () => true, sleep: () => Promise.resolve() },
    );
    expect(result).toBe(3);
  });
});
