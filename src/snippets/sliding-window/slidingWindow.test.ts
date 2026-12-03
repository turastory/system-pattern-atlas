import { describe, expect, it } from "vitest";

import {
  FixedWindow,
  SlidingWindowCounter,
  SlidingWindowLog,
  SubWindowCounter,
  type RateLimiter,
} from "@/snippets/sliding-window/slidingWindow";

const config = { limit: 10, windowMs: 1000 };

/** Sends `count` requests at `nowMs`; returns how many passed. */
function burst(limiter: RateLimiter, nowMs: number, count: number): number {
  let allowed = 0;
  for (let i = 0; i < count; i += 1) if (limiter.tryAcquire(nowMs).allowed) allowed += 1;
  return allowed;
}

describe("FixedWindow", () => {
  it("lets a full window through on each side of a boundary", () => {
    const window = new FixedWindow(config);
    expect(burst(window, 990, 12)).toBe(10);
    expect(burst(window, 1000, 12)).toBe(10);
  });

  it("says how long until the next window", () => {
    const window = new FixedWindow(config);
    burst(window, 0, 10);
    expect(window.tryAcquire(400)).toEqual({ allowed: false, retryAfterMs: 600 });
  });
});

describe("SlidingWindowLog", () => {
  it("never lets more than the limit through in any window", () => {
    const log = new SlidingWindowLog(config);
    expect(burst(log, 990, 12)).toBe(10);
    expect(burst(log, 1000, 12)).toBe(0);
    expect(burst(log, 1989, 1)).toBe(0);
    expect(burst(log, 1990, 12)).toBe(10);
  });

  it("drops timestamps exactly one window old", () => {
    const log = new SlidingWindowLog(config);
    burst(log, 0, 10);
    expect(log.count(999)).toBe(10);
    expect(log.count(1000)).toBe(0);
  });

  it("says when the oldest entry that has to leave falls out", () => {
    const log = new SlidingWindowLog(config);
    for (let i = 0; i < 10; i += 1) log.tryAcquire(i * 50);
    const decision = log.tryAcquire(600);
    expect(decision).toEqual({ allowed: false, retryAfterMs: 400 });
    expect(log.tryAcquire(600 + decision.retryAfterMs).allowed).toBe(true);
  });
});

describe("SlidingWindowCounter", () => {
  it("weights the previous window by how much of it still overlaps (Cloudflare's example)", () => {
    // 42 requests in the previous minute, 18 so far in a minute that started 15 s ago: 49.5.
    const counter = new SlidingWindowCounter({ limit: 100, windowMs: 60_000 });
    for (let i = 0; i < 42; i += 1) counter.tryAcquire(i * 1000);
    for (let i = 0; i < 18; i += 1) counter.tryAcquire(60_000 + i * 100);
    expect(counter.count(75_000)).toBeCloseTo(49.5);
  });

  it("takes half of a full previous window halfway through the next", () => {
    const counter = new SlidingWindowCounter(config);
    burst(counter, 100, 10);
    expect(counter.count(1500)).toBeCloseTo(5);
    expect(burst(counter, 1500, 10)).toBe(5);
  });

  it("forgets a window two windows back", () => {
    const counter = new SlidingWindowCounter(config);
    burst(counter, 100, 10);
    expect(counter.count(2100)).toBe(0);
  });

  it("lets more than the limit through when the previous window's requests came at its end", () => {
    const counter = new SlidingWindowCounter(config);
    expect(burst(counter, 950, 10)).toBe(10);
    // 300 ms later the estimate is 10 x 0.7 = 7, so 3 more pass with all 10 still under 1 s old.
    expect(burst(counter, 1300, 10)).toBe(3);
  });

  it("says when the falling weight makes room", () => {
    const counter = new SlidingWindowCounter(config);
    burst(counter, 0, 10);
    const decision = counter.tryAcquire(1000);
    expect(decision).toEqual({ allowed: false, retryAfterMs: 100 });
    expect(counter.tryAcquire(1000 + decision.retryAfterMs).allowed).toBe(true);
  });
});

describe("SubWindowCounter", () => {
  const sub = { ...config, subWindows: 10 };

  it("counts every sub-window that overlaps the last window, the partly expired one included", () => {
    const counter = new SubWindowCounter(sub);
    burst(counter, 950, 10);
    // The 900 ms sub-window still overlaps (1000, 1950], so nothing passes before 2000.
    expect(burst(counter, 1950, 1)).toBe(0);
    expect(burst(counter, 2000, 12)).toBe(10);
  });

  it("never lets more than the limit through in any window", () => {
    const counter = new SubWindowCounter(sub);
    const passed: number[] = [];
    for (let t = 0; t < 5000; t += 37) if (counter.tryAcquire(t).allowed) passed.push(t);
    for (const t of passed) {
      expect(passed.filter((at) => at > t - 1000 && at <= t).length).toBeLessThanOrEqual(10);
    }
    expect(passed.length).toBeGreaterThan(40);
  });

  it("says when enough old sub-windows stop counting", () => {
    const counter = new SubWindowCounter(sub);
    burst(counter, 50, 4);
    burst(counter, 150, 6);
    const decision = counter.tryAcquire(500);
    // The 0 ms sub-window (4 requests) stops overlapping at 1100.
    expect(decision).toEqual({ allowed: false, retryAfterMs: 600 });
    expect(burst(counter, 1100, 5)).toBe(4);
  });
});
