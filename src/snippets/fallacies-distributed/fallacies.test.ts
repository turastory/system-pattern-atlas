import { describe, expect, it } from "vitest";

import { createRng } from "@/shared/sim/rng";
import {
  call,
  fetchMs,
  NAIVE,
  Network,
  percentile,
  type Policy,
  run,
  Server,
} from "@/snippets/fallacies-distributed/fallacies";

const lossy = (seed: number) =>
  new Network({ lossRate: 0.02, oneWayMs: 20, jitterMs: 10, bytesPerMs: 0 }, createRng(seed));

const careful: Policy = {
  attemptTimeoutMs: 100,
  maxAttempts: 4,
  initialBackoffMs: 100,
  maxBackoffMs: 1000,
  backoffMultiplier: 2,
  deadlineMs: 1500,
  useIdempotencyKey: false,
};

describe("fallacies of distributed computing over a fake network", () => {
  it("looks fine while the network loses nothing", () => {
    const net = new Network(
      { lossRate: 0, oneWayMs: 20, jitterMs: 10, bytesPerMs: 0 },
      createRng(1),
    );
    const r = run(net, NAIVE, 500);
    expect([r.ok, r.charges, r.duplicates]).toEqual([500, 500, 0]);
  });

  it("leaves the naive client waiting forever when a message is lost", () => {
    const r = run(lossy(1), NAIVE, 1000);
    expect(r.hung).toBeGreaterThan(0);
    expect(r.ok + r.hung).toBe(1000);
    // A lost reply: the card was charged, the caller never hears about it.
    expect(r.chargedNotOk).toBeGreaterThan(0);
  });

  it("charges twice when the careful client retries without a key", () => {
    const r = run(lossy(1), careful, 1000);
    expect(r.hung).toBe(0);
    expect(r.duplicates).toBeGreaterThan(0);
  });

  it("charges once per call with an idempotency key", () => {
    const r = run(lossy(1), { ...careful, useIdempotencyKey: true }, 1000);
    expect(r.hung).toBe(0);
    expect(r.duplicates).toBe(0);
    expect(r.charges).toBeLessThanOrEqual(r.calls);
  });

  it("backs off 100, 200, 400 ms and stops at the deadline", () => {
    const net = new Network(
      { lossRate: 1, oneWayMs: 20, jitterMs: 0, bytesPerMs: 0 },
      createRng(1),
    );
    const all = call(net, new Server(), careful, 0);
    expect([all.outcome, all.attempts.length, all.ms]).toEqual(["failed", 4, 4 * 100 + 700]);
    const short = call(net, new Server(), { ...careful, deadlineMs: 500 }, 0);
    expect([short.outcome, short.attempts.length]).toEqual(["failed", 2]);
  });

  it("pays one round trip per call and the bytes over the bandwidth", () => {
    const net = () =>
      new Network({ lossRate: 0, oneWayMs: 20, jitterMs: 0, bytesPerMs: 1250 }, createRng(1));
    const chatty = fetchMs(net(), 100, 1, 2048);
    const batch = fetchMs(net(), 1, 100, 2048);
    expect(chatty).toBeGreaterThan(10 * batch);
    expect(fetchMs(net(), 1, 10_000, 2048)).toBeGreaterThan(chatty);
  });

  it("takes the nearest-rank percentile", () => {
    expect(percentile([5, 1, 4, 2, 3], 0.5)).toBe(3);
    expect(percentile([5, 1, 4, 2, 3], 0.99)).toBe(5);
    expect(percentile([], 0.5)).toBe(0);
  });
});
