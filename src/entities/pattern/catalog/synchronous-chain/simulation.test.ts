import { describe, expect, it } from "vitest";

import { sceneRequest, SERVICE } from "@/entities/pattern/catalog/synchronous-chain/simulation";

describe("synchronous-chain scenes", () => {
  it("answers the single hop", () => {
    const r = sceneRequest("one");
    expect([r.ok, r.hops.length]).toEqual([true, 1]);
  });

  it("fails the whole chain at its sixth hop", () => {
    const r = sceneRequest("chain");
    expect(r.ok).toBe(false);
    expect(r.hops.map((h) => h.ok)).toEqual([true, true, true, true, true, false, true, true]);
    // Hops after the failure never ran: the time is the first six hops'.
    const ran = r.hops.slice(0, 6).reduce((sum, h) => sum + h.ms, 0);
    expect(r.ms).toBeCloseTo(ran, 9);
  });

  it("adds the slow third hop to the whole chain's time", () => {
    const r = sceneRequest("tail");
    expect(r.ok).toBe(true);
    expect(r.hops[2]!.ms).toBeGreaterThan(SERVICE.slowMs);
    expect(r.ms).toBeGreaterThan(SERVICE.slowMs + 7 * SERVICE.baseMs);
  });

  it("waits for the slowest branch of the fan-out", () => {
    const r = sceneRequest("fanout");
    const slowest = Math.max(...r.hops.slice(1).map((h) => h.ms));
    expect(r.ok).toBe(true);
    expect(r.ms).toBeCloseTo(r.hops[0]!.ms + slowest, 9);
    expect(slowest).toBeGreaterThan(SERVICE.slowMs);
  });

  it("answers the async request after entry and broker, and retries one consumer step", () => {
    const r = sceneRequest("async");
    expect([r.ok, r.retries, r.hops.length]).toEqual([true, 1, 10]);
    expect(r.ms).toBeCloseTo(r.hops[0]!.ms + r.hops[1]!.ms, 9);
    expect(r.lagMs).toBeGreaterThan(1000);
  });

  it("fails the thumbnail's chain at its third hop", () => {
    const r = sceneRequest("thumb");
    expect([r.ok, r.hops.map((h) => h.ok)]).toEqual([false, [true, true, false, true]]);
  });
});
