import { describe, expect, it } from "vitest";

import { rolloutBounds, rolloutRounds } from "@/snippets/rolling-update/rolling";

describe("rolling update bounds", () => {
  it("defaults to 25% and rounds maxSurge up, maxUnavailable down", () => {
    expect(rolloutBounds(4)).toEqual({ surge: 1, unavailable: 1, maxPods: 5, minAvailable: 3 });
    expect(rolloutBounds(10)).toEqual({ surge: 3, unavailable: 2, maxPods: 13, minAvailable: 8 });
    expect(rolloutBounds(10, { maxSurge: "30%", maxUnavailable: "30%" })).toMatchObject({
      maxPods: 13,
      minAvailable: 7,
    });
  });

  it("refuses 0 for both, and uses maxUnavailable 1 when rounding makes both 0", () => {
    expect(() => rolloutBounds(4, { maxSurge: 0, maxUnavailable: 0 })).toThrow(/both be 0/);
    expect(rolloutBounds(3, { maxSurge: 0, maxUnavailable: "10%" })).toMatchObject({
      surge: 0,
      unavailable: 1,
    });
  });
});

describe("rolling update rounds", () => {
  it("adds one new Pod before removing an old one with maxSurge 1, maxUnavailable 0", () => {
    expect(rolloutRounds(4, { maxSurge: 1, maxUnavailable: 0 })).toEqual([
      { old: 4, new: 1 },
      { old: 3, new: 2 },
      { old: 2, new: 3 },
      { old: 1, new: 4 },
      { old: 0, new: 4 },
    ]);
  });

  it("removes before adding with maxSurge 0 and finishes in fewer rounds with larger batches", () => {
    expect(rolloutRounds(4, { maxSurge: 0, maxUnavailable: 1 })[0]).toEqual({ old: 3, new: 1 });
    expect(rolloutRounds(4, { maxSurge: 0, maxUnavailable: 1 })).toHaveLength(4);
    expect(rolloutRounds(4, { maxSurge: 2, maxUnavailable: 0 })).toHaveLength(3);
    expect(rolloutRounds(4, { maxSurge: "100%", maxUnavailable: 0 })).toEqual([
      { old: 4, new: 4 },
      { old: 0, new: 4 },
    ]);
    expect(rolloutRounds(4)).toHaveLength(3);
  });

  it("never leaves the bounds", () => {
    for (const strategy of [
      { maxSurge: 1, maxUnavailable: 0 },
      { maxSurge: 0, maxUnavailable: 2 },
      { maxSurge: 2, maxUnavailable: 0 },
      {},
    ] as const) {
      const { maxPods, minAvailable } = rolloutBounds(4, strategy);
      for (const round of rolloutRounds(4, strategy)) {
        expect(round.old + round.new).toBeLessThanOrEqual(maxPods);
        expect(round.old + round.new).toBeGreaterThanOrEqual(minAvailable);
      }
    }
  });
});
