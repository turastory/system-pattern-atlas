import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  fanOut,
  fanOutReaching,
  finishTime,
  slowShare,
  type Call,
} from "@/snippets/tail-latency-amplification/fanout";

/** A backend that answers `value` after `ms`, and records whether it was aborted. */
function backend(ms: number, value: string, aborted: string[], fails = false): Call<string> {
  return (signal) =>
    new Promise((resolve, reject) => {
      let isSettled = false;
      const timer = setTimeout(() => {
        isSettled = true;
        if (fails) reject(new Error(value));
        else resolve(value);
      }, ms);
      signal.addEventListener("abort", () => {
        if (isSettled) return;
        clearTimeout(timer);
        aborted.push(value);
      });
    });
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("fan-out arithmetic", () => {
  it("gives the paper's 63% for 100 servers that are slow 1 time in 100", () => {
    expect(slowShare(0.01, 1)).toBeCloseTo(0.01, 10);
    expect(slowShare(0.01, 100)).toBeCloseTo(0.634, 3);
  });

  it("gives almost one in five for 2,000 servers slow 1 time in 10,000", () => {
    expect(slowShare(0.0001, 2000)).toBeCloseTo(0.181, 3);
  });

  it("finds the fan-out at which half the requests meet a slow call", () => {
    expect(fanOutReaching(0.01, 0.5)).toBe(69);
    expect(slowShare(0.01, 69)).toBeGreaterThanOrEqual(0.5);
    expect(slowShare(0.01, 68)).toBeLessThan(0.5);
  });

  it("finishes at the slowest call, or at the need-th fastest when waiting for fewer", () => {
    const latencies = [12, 9, 100, 11, 10];
    expect(finishTime(latencies)).toBe(100);
    expect(finishTime(latencies, 4)).toBe(12);
    expect(() => finishTime([])).toThrow();
  });
});

describe("fanOut", () => {
  it("waits for every call by default", async () => {
    const aborted: string[] = [];
    const done = fanOut([backend(10, "a", aborted), backend(100, "b", aborted)]);
    await vi.advanceTimersByTimeAsync(100);
    const result = await done;
    expect(result.results).toEqual(["a", "b"]);
    expect(result.timedOut).toBe(false);
    expect(aborted).toEqual([]);
  });

  it("answers once enough calls are back and aborts the slow one", async () => {
    const aborted: string[] = [];
    const calls = [
      backend(10, "a", aborted),
      backend(12, "b", aborted),
      backend(1000, "c", aborted),
    ];
    const done = fanOut(calls, { need: 2 });
    await vi.advanceTimersByTimeAsync(12);
    const result = await done;
    expect(result.results).toEqual(["a", "b", undefined]);
    expect(result.answered).toBe(2);
    expect(aborted).toEqual(["c"]);
  });

  it("returns what has arrived when the deadline passes", async () => {
    const aborted: string[] = [];
    const done = fanOut([backend(10, "a", aborted), backend(1000, "b", aborted)], {
      deadlineMs: 50,
    });
    await vi.advanceTimersByTimeAsync(50);
    const result = await done;
    expect(result.timedOut).toBe(true);
    expect(result.results).toEqual(["a", undefined]);
    expect(aborted).toEqual(["b"]);
  });

  it("stops once failures leave too few calls to reach need", async () => {
    const aborted: string[] = [];
    const done = fanOut(
      [backend(5, "a", aborted, true), backend(6, "b", aborted, true), backend(900, "c", aborted)],
      { need: 2 },
    );
    await vi.advanceTimersByTimeAsync(6);
    const result = await done;
    expect(result.failed).toBe(2);
    expect(result.answered).toBe(0);
    expect(aborted).toEqual(["c"]);
  });
});
