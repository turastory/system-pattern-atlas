import { describe, expect, it } from "vitest";

import {
  AimdLimit,
  ConcurrencyLimiter,
  FixedLimit,
  GradientLimit,
  queueSize,
} from "@/snippets/adaptive-concurrency-limit/concurrencyLimit";

const AIMD = { initialLimit: 20, minLimit: 20, maxLimit: 200, backoffRatio: 0.9, timeoutMs: 5000 };

describe("ConcurrencyLimiter", () => {
  it("admits up to the limit and rejects the rest at once", () => {
    const limiter = new ConcurrencyLimiter(new FixedLimit(2));
    const a = limiter.tryAcquire(0);
    const b = limiter.tryAcquire(0);
    expect(a && b).toBeTruthy();
    expect(limiter.tryAcquire(0)).toBeUndefined();
    limiter.release(a!, 10);
    expect(limiter.tryAcquire(10)).toBeDefined();
  });
});

describe("AimdLimit", () => {
  it("adds one per finished request while at least half the limit is in flight", () => {
    const limit = new AimdLimit(AIMD);
    limit.onSample({ rttMs: 10, inflight: 10, didDrop: false });
    expect(limit.limit).toBe(21);
    limit.onSample({ rttMs: 10, inflight: 5, didDrop: false });
    expect(limit.limit).toBe(21);
  });

  it("multiplies by backoffRatio on a drop or past the timeout, not below minLimit", () => {
    const limit = new AimdLimit({ ...AIMD, initialLimit: 100 });
    limit.onSample({ rttMs: 10, inflight: 80, didDrop: true });
    expect(limit.limit).toBe(90);
    limit.onSample({ rttMs: 6000, inflight: 80, didDrop: false });
    expect(limit.limit).toBe(81);
    const low = new AimdLimit(AIMD);
    low.onSample({ rttMs: 10, inflight: 20, didDrop: true });
    expect(low.limit).toBe(20);
  });
});

describe("GradientLimit", () => {
  const config = {
    initialLimit: 20,
    minLimit: 4,
    maxConcurrency: 200,
    rttTolerance: 1,
    windowMs: 100,
  };
  /** One window of samples at `rtt` with `inflight` in flight, closing at `end`. */
  const windowAt = (limit: GradientLimit, end: number, rtt: number, inflight: number) => {
    limit.onSample({ rttMs: rtt, inflight, didDrop: false }, end - 100);
    limit.onSample({ rttMs: rtt, inflight, didDrop: false }, end);
  };

  it("grows by queueSize while latency stays at minRtt", () => {
    expect([1, 16, 36, 400].map(queueSize)).toEqual([4, 4, 6, 20]);
    const limit = new GradientLimit(config);
    windowAt(limit, 100, 50, 20);
    expect(limit.minRttMs).toBe(50);
    expect(limit.limit).toBe(24);
  });

  it("scales the limit by minRtt / sampleRtt when a queue forms, by half at most", () => {
    const limit = new GradientLimit({ ...config, initialLimit: 40 });
    windowAt(limit, 100, 50, 40);
    expect(limit.limit).toBe(46);
    windowAt(limit, 200, 100, 46);
    expect(limit.limit).toBe(46 * 0.5 + 6);
    windowAt(limit, 300, 500, 30);
    expect(limit.limit).toBe(29 * 0.5 + 5);
  });

  it("does not grow while fewer than half the limit are in flight", () => {
    const limit = new GradientLimit(config);
    windowAt(limit, 100, 50, 5);
    expect(limit.limit).toBe(20);
  });

  it("forgets minRtt and drops to queueSize every probeInterval windows", () => {
    const limit = new GradientLimit({ ...config, initialLimit: 36, probeInterval: 3 });
    windowAt(limit, 100, 50, 36);
    windowAt(limit, 200, 100, 42);
    expect(limit.minRttMs).toBe(50);
    expect(limit.limit).toBe(27);
    windowAt(limit, 300, 100, 40);
    expect(limit.minRttMs).toBe(0);
    expect(limit.limit).toBe(5);
    windowAt(limit, 400, 100, 5);
    expect(limit.minRttMs).toBe(100);
    expect(limit.limit).toBe(9);
  });
});
