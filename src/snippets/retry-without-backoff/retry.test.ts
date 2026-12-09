import { describe, expect, it } from "vitest";

import {
  BASE,
  type Config,
  createRng,
  RETRY_FIXED,
  RETRY_JITTER,
  RETRY_NOW,
  RETRY_QUOTA,
  run,
  wait,
} from "@/snippets/retry-without-backoff/retry";

const outage = (outageStartMs: number, outageEndMs: number): Config => ({
  ...BASE,
  outageStartMs,
  outageEndMs,
});

describe("retry without backoff", () => {
  it("replays the same run for the same seed", () => {
    for (const p of [RETRY_NOW, RETRY_FIXED, RETRY_JITTER, RETRY_QUOTA])
      expect(run(BASE, p)).toEqual(run(BASE, p));
  });

  it("rides out a 50 ms blip even when retrying right away", () => {
    const r = run(outage(1_000, 1_050), RETRY_NOW);
    expect(r.succeeded).toBe(r.requests);
    expect(r.wasted).toBe(0);
    expect(r.recoveredAtMs).toBeGreaterThan(0);
    expect(r.recoveredAtMs).toBeLessThanOrEqual(1_200);
  });

  it("never recovers from a one-second outage without backoff", () => {
    const now = run(BASE, RETRY_NOW);
    const fixed = run(BASE, RETRY_FIXED);
    const jitter = run(BASE, RETRY_JITTER);
    expect([now.recoveredAtMs, fixed.recoveredAtMs]).toEqual([-1, -1]);
    expect(now.peakPerSec).toBeGreaterThan(100 * 1_000);
    expect(now.wasted).toBeGreaterThan(0);
    expect(now.attempts).toBeGreaterThan(fixed.attempts);
    expect(fixed.attempts).toBeGreaterThan(10 * jitter.attempts);
    expect(jitter.recoveredAtMs).toBeGreaterThanOrEqual(BASE.outageEndMs);
    expect(jitter.succeeded).toBe(jitter.requests);
  });

  it("stops retrying with a quota in a three-second outage", () => {
    const long = outage(1_000, 4_000);
    expect(run(long, RETRY_JITTER).recoveredAtMs).toBe(-1);
    const quota = run(long, RETRY_QUOTA);
    expect(quota.recoveredAtMs).toBe(long.outageEndMs);
    expect(quota.refused).toBeGreaterThan(0);
    expect(quota.wasted).toBe(0);
  });

  it("waits nothing, a fixed time, or up to the capped exponential", () => {
    const rng = createRng(1);
    expect(wait(RETRY_NOW, 3, rng)).toBe(0);
    expect(wait(RETRY_FIXED, 3, rng)).toBe(100);
    const exp = { strategy: "exponential", baseMs: 20, capMs: 1_000 } as const;
    expect([1, 2, 6, 7, 20].map((retry) => wait(exp, retry, rng))).toEqual([
      20, 40, 640, 1_000, 1_000,
    ]);
    for (let retry = 1; retry < 12; retry++) {
      const ms = wait(RETRY_JITTER, retry, rng);
      expect(ms).toBeGreaterThanOrEqual(0);
      expect(ms).toBeLessThan(1_000);
    }
  });
});
