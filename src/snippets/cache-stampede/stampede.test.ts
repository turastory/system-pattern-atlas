import { describe, expect, it } from "vitest";

import {
  decide,
  shouldRecomputeEarly,
  StampedeCache,
  type StampedePolicy,
} from "@/snippets/cache-stampede/stampede";

const OFF: StampedePolicy = { lock: false, serveStale: false, beta: 0 };

/** A clock the test moves by hand, and an origin that answers when the test says so. */
function harness(policy: StampedePolicy) {
  let now = 0;
  let version = 0;
  const pending: (() => void)[] = [];
  const origin = { calls: 0 };
  const cache = new StampedeCache<string>(policy, 10_000, () => now);
  const load = () => {
    origin.calls += 1;
    return new Promise<string>((resolve) => {
      pending.push(() => resolve(`v${(version += 1)}`));
    });
  };
  return {
    cache,
    origin,
    load,
    tick: (ms: number) => (now += ms),
    finishLoads: async () => {
      for (const resolve of pending.splice(0)) resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

describe("cache stampede defenses", () => {
  it("sends every concurrent miss to the origin without a lock", async () => {
    const h = harness(OFF);
    const reads = Array.from({ length: 50 }, () => h.cache.get("home", h.load));
    await h.finishLoads();
    await Promise.all(reads);
    expect(h.origin.calls).toBe(50);
  });

  it("loads once with a lock and gives every waiter that value", async () => {
    const h = harness({ ...OFF, lock: true });
    const reads = Array.from({ length: 50 }, () => h.cache.get("home", h.load));
    await h.finishLoads();
    expect(new Set(await Promise.all(reads))).toEqual(new Set(["v1"]));
    expect(h.origin.calls).toBe(1);
  });

  it("serves the stale value at once after expiry and updates it once", async () => {
    const h = harness({ ...OFF, serveStale: true });
    const first = h.cache.get("home", h.load);
    await h.finishLoads();
    expect(await first).toBe("v1");
    h.tick(10_000);
    const reads = await Promise.all(Array.from({ length: 50 }, () => h.cache.get("home", h.load)));
    expect(new Set(reads)).toEqual(new Set(["v1"]));
    expect(h.origin.calls).toBe(2);
    await h.finishLoads();
    expect(await h.cache.get("home", h.load)).toBe("v2");
  });

  it("does not help a cold key: there is no stale value to serve", () => {
    expect(decide(undefined, 0, true, { ...OFF, serveStale: true }, Math.random)).toBe("load");
  });

  it("recomputes early with the XFetch rule", () => {
    const entry = { value: "v", expiresAt: 10_000, deltaMs: 500 };
    // u = 1 - random(); the gap is -delta * beta * ln(u).
    expect(shouldRecomputeEarly(entry, 9_000, 1, () => 0)).toBe(false); // gap 0
    expect(shouldRecomputeEarly(entry, 9_000, 1, () => 1 - Math.exp(-2))).toBe(true); // gap 1000
    expect(shouldRecomputeEarly(entry, 9_000, 1, () => 1 - Math.exp(-1.9))).toBe(false); // gap 950
    expect(shouldRecomputeEarly(entry, 9_000, 2, () => 1 - Math.exp(-1))).toBe(true); // gap 1000
    expect(shouldRecomputeEarly(entry, 9_000, 0, () => 0.999_999)).toBe(false);
  });

  it("waits instead of a second early recomputation while a lock is held", () => {
    const entry = { value: "v", expiresAt: 10_000, deltaMs: 500 };
    const policy = { lock: true, serveStale: false, beta: 1 };
    expect(decide(entry, 9_999, false, policy, () => 0.999)).toBe("refresh-early");
    expect(decide(entry, 9_999, true, policy, () => 0.999)).toBe("hit");
    expect(decide(entry, 10_000, true, policy, () => 0.999)).toBe("wait");
  });
});
