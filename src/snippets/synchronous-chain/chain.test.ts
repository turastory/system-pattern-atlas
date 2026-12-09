import { describe, expect, it } from "vitest";

import { createRng } from "@/shared/sim/rng";
import { request, run, type Service } from "@/snippets/synchronous-chain/chain";

const svc: Service = { availability: 0.999, baseMs: 5, jitterMs: 2, slowRate: 0.004, slowMs: 100 };
const go = (shape: "chain" | "fanout" | "async", k: number) =>
  run(svc, createRng(1), shape, k, 100_000, 1000);

describe("requests through k services", () => {
  it("loses availability as the product of the hops in a chain", () => {
    for (const k of [1, 2, 4, 8]) {
      const r = go("chain", k);
      expect(Math.abs(r.ok / r.requests - svc.availability ** k)).toBeLessThan(0.001);
    }
  });

  it("adds every hop's latency and the slow calls' tail in a chain", () => {
    const one = go("chain", 1);
    const eight = go("chain", 8);
    expect(eight.p50Ms).toBeGreaterThan(7 * one.p50Ms);
    expect(eight.p99Ms).toBeGreaterThan(svc.slowMs);
  });

  it("cuts the median with a fan-out but keeps the failures and the tail", () => {
    const chain = go("chain", 8);
    const fan = go("fanout", 8);
    expect(fan.ok).toBe(chain.ok);
    expect(fan.p50Ms).toBeLessThan(chain.p50Ms / 3);
    expect(fan.p99Ms).toBeGreaterThan(svc.slowMs);
  });

  it("answers async requests after two hops whatever k is, and retries consumers later", () => {
    for (const k of [2, 4, 8]) {
      const r = go("async", k);
      expect(Math.abs(r.ok / r.requests - svc.availability ** 2)).toBeLessThan(0.001);
      expect(r.p99Ms).toBeLessThan(2 * (svc.baseMs + svc.jitterMs));
      expect(r.retried).toBeGreaterThan(0);
      expect(r.maxLagMs).toBeGreaterThan(1000);
    }
  });

  it("stops the chain at a failed hop", () => {
    const r = request(
      { ...svc, availability: 0, jitterMs: 0, slowRate: 0 },
      createRng(1),
      "chain",
      4,
      1000,
    );
    expect([r.ok, r.ms, r.hops.length]).toEqual([false, 5, 4]);
  });
});
