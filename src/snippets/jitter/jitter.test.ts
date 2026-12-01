import { describe, expect, it } from "vitest";

import {
  Backoff,
  backoffCapMs,
  callWithJitter,
  waitRangeMs,
  type JitterKind,
  type JitterPolicy,
} from "@/snippets/jitter/jitter";

const policy: JitterPolicy = {
  waitDurationMs: 100,
  exponentialBackoffMultiplier: 2,
  exponentialMaxWaitDurationMs: 2000,
  randomizedWaitFactor: 0.5,
};

/** The waits of `retries` retries with a fixed random value. */
function waits(kind: JitterKind, value: number, retries = 6, p = policy): number[] {
  const backoff = new Backoff(kind, p, () => value);
  return Array.from({ length: retries }, () => backoff.next());
}

describe("caps", () => {
  it("double from waitDuration up to exponentialMaxWaitDuration", () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => backoffCapMs(n, policy))).toEqual([
      100, 200, 400, 800, 1600, 2000,
    ]);
  });
});

describe("Backoff", () => {
  it("waits exactly the cap without jitter", () => {
    expect(waits("none", 0.3)).toEqual([100, 200, 400, 800, 1600, 2000]);
  });

  it("full jitter picks from 0 up to the cap", () => {
    expect(waits("full", 0)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(waits("full", 0.5)).toEqual([50, 100, 200, 400, 800, 1000]);
  });

  it("equal jitter keeps at least half of the cap", () => {
    expect(waits("equal", 0)).toEqual([50, 100, 200, 400, 800, 1000]);
    expect(waits("equal", 0.5)).toEqual([75, 150, 300, 600, 1200, 1500]);
  });

  it("decorrelated jitter grows from the previous wait, times 3 at most", () => {
    // random 1: each wait is 3x the last, then the cap.
    expect(waits("decorrelated", 0.999999).map(Math.round)).toEqual([
      300, 900, 2000, 2000, 2000, 2000,
    ]);
    // random 0: never below waitDuration.
    expect(waits("decorrelated", 0)).toEqual([100, 100, 100, 100, 100, 100]);
  });

  it("randomized wait spreads +-randomizedWaitFactor around the uncapped wait", () => {
    expect(waits("randomized", 0, 3)).toEqual([50, 100, 200]);
    expect(waits("randomized", 0.5, 3)).toEqual([100, 200, 400]);
    expect(waits("randomized", 0.999999, 3).map(Math.round)).toEqual([150, 300, 600]);
  });

  it("randomized wait loses its jitter once the spread is past the cap", () => {
    // Retry 6: 3,200 ms uncapped, spread 1,600 to 4,800 ms, all clamped to 2,000 ms.
    expect(waitRangeMs("randomized", 6, policy)).toEqual([1600, 2000]);
    expect(waitRangeMs("randomized", 7, policy)).toEqual([2000, 2000]);
    const atRetry7 = [0, 0.25, 0.5, 0.75, 0.99].map((value) => waits("randomized", value, 7)[6]);
    expect(new Set(atRetry7)).toEqual(new Set([2000]));
  });
});

describe("callWithJitter", () => {
  it("sleeps a jittered wait before each retry and stops at maxAttempts", async () => {
    const slept: number[] = [];
    let calls = 0;
    await expect(
      callWithJitter(
        () => {
          calls += 1;
          return Promise.reject(new Error("503"));
        },
        {
          kind: "full",
          policy,
          maxAttempts: 4,
          isRetryable: () => true,
          random: () => 0.5,
          sleep: async (ms) => {
            slept.push(ms);
          },
        },
      ),
    ).rejects.toThrow("503");
    expect(calls).toBe(4);
    expect(slept).toEqual([50, 100, 200]);
  });

  it("does not retry errors that are not retryable", async () => {
    const slept: number[] = [];
    await expect(
      callWithJitter(() => Promise.reject(new Error("400")), {
        kind: "full",
        policy,
        maxAttempts: 4,
        isRetryable: () => false,
        sleep: async (ms) => {
          slept.push(ms);
        },
      }),
    ).rejects.toThrow("400");
    expect(slept).toEqual([]);
  });

  it("returns as soon as an attempt succeeds", async () => {
    const result = await callWithJitter(
      (attempt) => (attempt < 3 ? Promise.reject(new Error("503")) : Promise.resolve(attempt)),
      {
        kind: "equal",
        policy,
        maxAttempts: 4,
        isRetryable: () => true,
        sleep: () => Promise.resolve(),
      },
    );
    expect(result).toBe(3);
  });
});
