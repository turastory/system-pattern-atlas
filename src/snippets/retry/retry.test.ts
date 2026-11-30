import { describe, expect, it } from "vitest";

import {
  AttemptError,
  callWithRetry,
  decideRetry,
  RetriesExhaustedError,
  type FailedAttempt,
  type RetryConfig,
} from "@/snippets/retry/retry";

const config: RetryConfig = { maxAttempts: 3, waitDurationMs: 100, timeoutMs: 1000 };
const failed = (overrides: Partial<FailedAttempt>): FailedAttempt => ({
  failure: "unavailable",
  attempts: 1,
  elapsedMs: 50,
  idempotent: true,
  ...overrides,
});

describe("decideRetry", () => {
  it("retries a 503 on an idempotent request after waitDuration", () => {
    expect(decideRetry(failed({}), config)).toEqual({ retry: true, delayMs: 100 });
  });

  it("never retries a client error", () => {
    expect(decideRetry(failed({ failure: "client-error" }), config)).toEqual({
      retry: false,
      reason: "not-retryable",
    });
  });

  it("does not retry a call the circuit breaker rejected", () => {
    expect(decideRetry(failed({ failure: "breaker-open" }), config)).toEqual({
      retry: false,
      reason: "breaker-open",
    });
  });

  it("does not resend a non-idempotent request that may have been applied", () => {
    for (const failure of ["unavailable", "timeout"] as const) {
      expect(decideRetry(failed({ failure, idempotent: false }), config)).toEqual({
        retry: false,
        reason: "not-idempotent",
      });
    }
  });

  it("resends any request whose connection never completed", () => {
    expect(decideRetry(failed({ failure: "connect-failure", idempotent: false }), config)).toEqual({
      retry: true,
      delayMs: 100,
    });
  });

  it("stops at maxAttempts, which includes the first attempt", () => {
    expect(decideRetry(failed({ attempts: 2 }), config).retry).toBe(true);
    expect(decideRetry(failed({ attempts: 3 }), config)).toEqual({
      retry: false,
      reason: "attempts-exhausted",
    });
  });

  it("does not start a retry that would begin at or after the deadline", () => {
    expect(decideRetry(failed({ elapsedMs: 899 }), config).retry).toBe(true);
    expect(decideRetry(failed({ elapsedMs: 900 }), config)).toEqual({
      retry: false,
      reason: "budget-exhausted",
    });
    expect(decideRetry(failed({ elapsedMs: 5000 }), { ...config, timeoutMs: 0 }).retry).toBe(true);
  });
});

describe("callWithRetry", () => {
  const noSleep = () => Promise.resolve();

  it("returns the first success and reports the attempt number to send", async () => {
    const seen: number[] = [];
    const result = await callWithRetry(
      async (_signal, attempt) => {
        seen.push(attempt);
        if (attempt < 3) throw new AttemptError("unavailable");
        return "ok";
      },
      { config, idempotent: true, sleep: noSleep },
    );
    expect(result).toBe("ok");
    expect(seen).toEqual([1, 2, 3]);
  });

  it("gives up with the reason and the last error", async () => {
    const error = callWithRetry(() => Promise.reject(new AttemptError("timeout")), {
      config,
      idempotent: false,
      sleep: noSleep,
    });
    await expect(error).rejects.toBeInstanceOf(RetriesExhaustedError);
    await expect(error).rejects.toMatchObject({ reason: "not-idempotent", attempts: 1 });
  });

  it("does not retry errors it cannot classify", async () => {
    let calls = 0;
    await expect(
      callWithRetry(
        () => {
          calls += 1;
          return Promise.reject(new Error("bug"));
        },
        { config, idempotent: true, sleep: noSleep },
      ),
    ).rejects.toMatchObject({ reason: "not-retryable" });
    expect(calls).toBe(1);
  });

  it("stops when the whole call's budget runs out during a wait", async () => {
    await expect(
      callWithRetry(() => Promise.reject(new AttemptError("unavailable")), {
        config: { maxAttempts: 5, waitDurationMs: 40, timeoutMs: 60 },
        idempotent: true,
      }),
    ).rejects.toMatchObject({ reason: "budget-exhausted", attempts: 2 });
  });
});
