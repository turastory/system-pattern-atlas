import { describe, expect, it } from "vitest";

import { createRng } from "@/shared/sim/rng";
import {
  HashRing,
  leastRequest,
  moduloPick,
  movedShare,
  powerOfTwo,
  randomPick,
  roundRobin,
} from "@/snippets/lb-algorithms/pickers";

describe("load balancing pickers", () => {
  it("takes the backends in turn with round robin", () => {
    const next = roundRobin(4);
    expect([next(), next(), next(), next(), next()]).toEqual([0, 1, 2, 3, 0]);
  });

  it("picks the backend with the fewest requests in flight", () => {
    const random = createRng(1);
    expect(leastRequest([3, 1, 4, 2], random)).toBe(1);
    const ties = new Set(Array.from({ length: 50 }, () => leastRequest([2, 0, 0, 5], random)));
    expect([...ties].toSorted()).toEqual([1, 2]);
  });

  it("compares two different backends and keeps the less busy one", () => {
    const random = createRng(7);
    // The busiest backend is never chosen: one of the two picks is always less busy.
    const picks = Array.from({ length: 500 }, () => powerOfTwo([0, 1, 2, 9], random));
    expect(picks).not.toContain(3);
    // The least busy one wins whenever it is drawn: 3 of the 6 pairs.
    expect(picks.filter((pick) => pick === 0).length / picks.length).toBeCloseTo(0.5, 1);
  });

  it("spreads random picks over every backend", () => {
    const random = createRng(3);
    const seen = new Set(Array.from({ length: 100 }, () => randomPick(4, random)));
    expect(seen.size).toBe(4);
  });

  it("moves most keys with mod n and about 1/n with a hash ring when a backend is added", () => {
    const keys = Array.from({ length: 10_000 }, (_, i) => `k${i}`);
    const four = ["a", "b", "c", "d"];
    const five = [...four, "e"];
    const modulo = movedShare(
      keys,
      (key) => moduloPick(key, four),
      (key) => moduloPick(key, five),
    );
    expect(modulo).toBeGreaterThan(0.75);
    const before = new HashRing(four);
    const after = new HashRing(five);
    const ring = movedShare(
      keys,
      (key) => before.pick(key),
      (key) => after.pick(key),
    );
    expect(ring).toBeGreaterThan(0.15);
    expect(ring).toBeLessThan(0.25);
    // Keys only move to the new backend.
    for (const key of keys)
      if (before.pick(key) !== after.pick(key)) expect(after.pick(key)).toBe("e");
  });
});
