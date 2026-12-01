import { describe, expect, it } from "vitest";

import {
  AdaptiveConcurrencyLimiter,
  GradientController,
  isStale,
  OverloadedError,
  percentile,
  type GradientControllerConfig,
} from "@/snippets/load-shedding/loadShedding";

const config: GradientControllerConfig = {
  concurrencyUpdateIntervalMs: 100,
  maxConcurrencyLimit: 1000,
  sampleAggregatePercentile: 50,
  minRttIntervalMs: 60_000,
  requestCount: 5,
  jitter: 0,
  minConcurrency: 3,
  buffer: 25,
};

/** Sends `count` requests at `now` that each take `latencyMs`; returns how many were admitted. */
function serve(c: GradientController, now: number, count: number, latencyMs: number): number {
  let admitted = 0;
  for (let i = 0; i < count; i += 1) {
    if (!c.tryAcquire(now)) continue;
    admitted += 1;
    c.onComplete(now, now + latencyMs);
  }
  return admitted;
}

/** Measures minRTT at `latencyMs` with requestCount requests, from time 0. */
function measured(latencyMs: number): GradientController {
  const c = new GradientController(config, 0);
  for (let i = 0; i < config.requestCount; i += 1) serve(c, i, 1, latencyMs);
  return c;
}

describe("percentile", () => {
  it("uses the nearest rank", () => {
    expect(percentile([40, 10, 30, 20], 50)).toBe(20);
    expect(percentile([40, 10, 30, 20], 90)).toBe(40);
  });
});

describe("GradientController", () => {
  it("starts pinned to min_concurrency while it measures minRTT", () => {
    const c = new GradientController(config, 0);
    expect(c.gauges.minRttCalculationActive).toBe(true);
    expect([c.tryAcquire(0), c.tryAcquire(0), c.tryAcquire(0), c.tryAcquire(0)]).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it("takes minRTT from request_count samples, then restores the limit it had", () => {
    const c = measured(40);
    expect(c.gauges).toMatchObject({ minRttMs: 40, minRttCalculationActive: false });
    expect(c.concurrencyLimit).toBe(3);
  });

  it("grows the limit by at most 2x plus sqrt while latency stays at minRTT", () => {
    const c = measured(40);
    // gradient = (40 + 25%) / 40 = 1.25: 3 * 1.25 = 3.75, + sqrt(3.75) = 5.68, floor 5.
    serve(c, 50, 3, 40);
    c.advance(144);
    expect(c.gauges.gradient).toBe(1.25);
    expect(c.concurrencyLimit).toBe(5);
  });

  it("cuts the limit when sampleRTT rises above the buffered minRTT, at most by half", () => {
    const c = measured(40);
    for (let t = 50; t < 1050; t += 100) serve(c, t, 50, 40); // grow first
    c.advance(1144);
    const before = c.concurrencyLimit;
    serve(c, 1200, 10, 400); // completes at 1600, inside the window that ends at 1644
    c.advance(1644);
    expect(c.gauges.gradient).toBe(0.5);
    const halved = before * 0.5;
    expect(c.concurrencyLimit).toBe(Math.floor(halved + Math.sqrt(halved)));
  });

  it("never goes above max_concurrency_limit", () => {
    const c = new GradientController({ ...config, maxConcurrencyLimit: 20 }, 0);
    for (let i = 0; i < config.requestCount; i += 1) serve(c, i, 1, 40);
    for (let t = 50; t < 2050; t += 100) serve(c, t, 30, 40);
    expect(c.concurrencyLimit).toBe(20);
  });

  it("measures minRTT again after `interval`, pinning the limit meanwhile", () => {
    const c = measured(40);
    for (let t = 50; t < 1050; t += 100) serve(c, t, 50, 40);
    c.advance(60_100);
    expect(c.gauges.minRttCalculationActive).toBe(true);
    expect(c.concurrencyLimit).toBe(3);
  });

  it("ignores samples from requests sent before the minRTT window", () => {
    const late = new GradientController(config, 100);
    late.tryAcquire(100);
    late.onComplete(50, 140);
    expect(late.gauges.minRttMs).toBe(0);
  });

  it("frees the slot without a sample when the caller goes away", () => {
    const c = new GradientController(config, 0);
    c.tryAcquire(0);
    c.onCancel(10);
    expect(c.inFlight).toBe(0);
  });
});

describe("isStale", () => {
  it("drops a request only when it waited longer than maxQueueMs", () => {
    expect(isStale(0, 500, 500)).toBe(false);
    expect(isStale(0, 501, 500)).toBe(true);
  });
});

describe("AdaptiveConcurrencyLimiter", () => {
  it("rejects with 503 over the limit and frees the slot when the handler ends", async () => {
    const limiter = new AdaptiveConcurrencyLimiter(config, () => 0);
    const gates: (() => void)[] = [];
    const slow = () => new Promise<string>((resolve) => gates.push(() => resolve("ok")));
    const running = [limiter.run(slow), limiter.run(slow), limiter.run(slow)];
    await expect(limiter.run(slow)).rejects.toBeInstanceOf(OverloadedError);
    for (const open of gates) open();
    await expect(Promise.all(running)).resolves.toEqual(["ok", "ok", "ok"]);
    await expect(limiter.run(async () => "again")).resolves.toBe("again");
  });

  it("frees the slot when the handler throws", async () => {
    const limiter = new AdaptiveConcurrencyLimiter(config, () => 0);
    for (let i = 0; i < 4; i += 1) {
      await expect(limiter.run(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    }
  });
});
