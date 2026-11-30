import { describe, expect, it } from "vitest";

import {
  Backoff,
  callWithTimeouts,
  effectivePerTryTimeoutMs,
  percentile,
  TimedRequest,
  type TimeoutConfig,
} from "@/snippets/timeout/timeouts";

const config: TimeoutConfig = {
  connectTimeoutMs: 250,
  timeoutMs: 1000,
  perTryTimeoutMs: 300,
  numRetries: 2,
  baseIntervalMs: 25,
  maxIntervalMs: 250,
};
/** random() = 0 makes every backoff 0 ms, so times are easy to read. */
const noJitter = () => 0;

describe("TimedRequest", () => {
  it("succeeds when the response comes before every timer", () => {
    const request = new TimedRequest(config, 0, noJitter);
    request.connected(1, 10);
    request.responded(1, 120);
    expect(request.result).toEqual({ kind: "success", status: 200, at: 120 });
  });

  it("starts the per-try timer after the connection, not with the attempt", () => {
    const request = new TimedRequest(config, 0, noJitter);
    request.connected(1, 200);
    expect(request.phaseDeadline).toBe(500);
    request.responded(1, 480);
    expect(request.result?.kind).toBe("success");
  });

  it("retries after a per-try timeout and succeeds on the next attempt", () => {
    const request = new TimedRequest(config, 0, noJitter);
    request.connected(1, 10);
    request.fireTimers(310); // per-try timeout at 10 + 300, backoff 0 starts attempt 2
    expect(request.attempts[0]?.end).toBe("per-try-timeout");
    expect(request.attempt.number).toBe(2);
    expect(request.attempt.startedAt).toBe(310);
    request.connected(2, 320);
    request.responded(2, 400);
    expect(request.result).toEqual({ kind: "success", status: 200, at: 400 });
  });

  it("ends with 504 when the route timeout fires during a retry, without more retries", () => {
    const request = new TimedRequest({ ...config, timeoutMs: 800 }, 0, noJitter);
    request.connected(1, 10);
    request.fireTimers(310);
    request.connected(2, 320);
    request.fireTimers(620);
    request.connected(3, 630);
    request.fireTimers(2000);
    expect(request.result).toEqual({ kind: "timeout", status: 504, at: 800 });
    expect(request.attempts.map((attempt) => attempt.end)).toEqual([
      "per-try-timeout",
      "per-try-timeout",
      "timeout",
    ]);
    expect(request.retriesLeft).toBe(0);
  });

  it("ends with 503 after connect timeouts use up the retries", () => {
    const request = new TimedRequest({ ...config, timeoutMs: 0 }, 0, noJitter);
    request.fireTimers(10_000);
    expect(request.attempts.map((attempt) => attempt.startedAt)).toEqual([0, 250, 500]);
    expect(request.result).toEqual({ kind: "connect-failure", status: 503, at: 750 });
  });

  it("ends with 504 after per-try timeouts use up the retries", () => {
    const request = new TimedRequest({ ...config, timeoutMs: 0, numRetries: 0 }, 0, noJitter);
    request.connected(1, 5);
    request.fireTimers(10_000);
    expect(request.result).toEqual({ kind: "per-try-timeout", status: 504, at: 305 });
  });

  it("lets the timer win when a response arrives exactly at the deadline", () => {
    const request = new TimedRequest({ ...config, numRetries: 0 }, 0, noJitter);
    request.connected(1, 0);
    request.responded(1, 300);
    expect(request.result?.kind).toBe("per-try-timeout");
  });

  it("ignores a response for an attempt that already timed out", () => {
    const request = new TimedRequest(config, 0, noJitter);
    request.connected(1, 0);
    request.fireTimers(300);
    request.responded(1, 350);
    expect(request.result).toBeNull();
    expect(request.phase).toBe("connecting");
  });

  it("waits forever with no timeouts", () => {
    const request = new TimedRequest({ ...config, timeoutMs: 0, perTryTimeoutMs: 0 }, 0, noJitter);
    request.connected(1, 10);
    request.fireTimers(1_000_000);
    expect(request.phase).toBe("waiting");
    expect(request.nextTimerAt).toBe(Infinity);
  });
});

describe("effectivePerTryTimeoutMs", () => {
  it("ignores a per-try timeout that is not shorter than the route timeout", () => {
    expect(effectivePerTryTimeoutMs({ ...config, perTryTimeoutMs: 1000 })).toBe(0);
    expect(effectivePerTryTimeoutMs({ ...config, perTryTimeoutMs: 999 })).toBe(999);
    expect(effectivePerTryTimeoutMs({ ...config, timeoutMs: 0, perTryTimeoutMs: 5000 })).toBe(5000);
  });
});

describe("Backoff", () => {
  it("draws from [0, interval) with the interval doubling up to max_interval", () => {
    const backoff = new Backoff(config, () => 0.999);
    expect([1, 2, 3, 4, 5, 6].map(() => backoff.nextDelayMs())).toEqual([
      24, 49, 99, 199, 249, 249,
    ]);
  });
});

describe("percentile", () => {
  it("uses the nearest rank", () => {
    const latencies = Array.from({ length: 1000 }, (_, index) => index + 1);
    expect(percentile(latencies, 50)).toBe(500);
    expect(percentile(latencies, 99)).toBe(990);
    expect(percentile(latencies, 99.9)).toBe(999);
    expect(percentile([], 99)).toBeNaN();
  });
});

/** A send that answers after `ms`, or rejects when the signal aborts first. */
function answerAfter(ms: number) {
  return (signal: AbortSignal) =>
    new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => resolve(`after ${ms}`), ms);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    });
}

describe("callWithTimeouts", () => {
  const short = { ...config, timeoutMs: 400, perTryTimeoutMs: 60, numRetries: 2 };

  it("retries after a per-try timeout", async () => {
    const delays = [1000, 10];
    let calls = 0;
    const result = await callWithTimeouts(
      (signal) => answerAfter(delays[calls++] ?? 10)(signal),
      short,
      noJitter,
    );
    expect(result).toBe("after 10");
    expect(calls).toBe(2);
  });

  it("stops at the overall timeout even with retries left", async () => {
    let calls = 0;
    const started = Date.now();
    await expect(
      callWithTimeouts(
        (signal) => {
          calls += 1;
          return answerAfter(10_000)(signal);
        },
        { ...short, timeoutMs: 150, numRetries: 10 },
        noJitter,
      ),
    ).rejects.toMatchObject({ name: "TimeoutError" });
    expect(calls).toBeLessThanOrEqual(3);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("does not retry errors that are not timeouts", async () => {
    let calls = 0;
    await expect(
      callWithTimeouts(
        () => {
          calls += 1;
          return Promise.reject(new Error("400 Bad Request"));
        },
        short,
        noJitter,
      ),
    ).rejects.toThrow("400 Bad Request");
    expect(calls).toBe(1);
  });
});
