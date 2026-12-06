import { describe, expect, it } from "vitest";

import {
  BOUNDED,
  MOVED,
  REMOVAL,
  SPREAD,
} from "@/entities/pattern/catalog/consistent-hashing/simulation";

describe("consistent-hashing recorded runs", () => {
  it("moves most keys with mod N and about a fifth with a ring or jump hash", () => {
    expect(MOVED.modulo).toBeGreaterThan(0.75);
    expect(MOVED.nginxHash).toBeGreaterThan(0.75);
    for (const fraction of [MOVED.ringV100, MOVED.nginxConsistent, MOVED.jump]) {
      expect(fraction).toBeGreaterThan(0.15);
      expect(fraction).toBeLessThan(0.25);
    }
  });

  it("evens out keys per node as points per node grow", () => {
    const max = SPREAD.map((run) => run.maxOverMean);
    expect(max.slice(0, 4)).toEqual([...max.slice(0, 4)].sort((a, b) => b - a));
    expect(SPREAD.at(-1)).toMatchObject({ label: "jump", points: 0 });
    expect(SPREAD.at(-1)!.maxOverMean).toBeLessThan(SPREAD[3]!.maxOverMean);
  });

  it("hands a leaving node's keys to one neighbour with one point and to all with 100", () => {
    expect(REMOVAL[0]!.movedTo.filter((n) => n > 0)).toHaveLength(1);
    expect(REMOVAL[1]!.movedTo.filter((n) => n > 0)).toHaveLength(4);
  });

  it("caps every node at 1.25 times the mean with bounded loads", () => {
    expect(Math.max(...BOUNDED.bounded)).toBe(BOUNDED.capacity);
    expect(BOUNDED.bounded.reduce((a, b) => a + b)).toBe(10_000);
    expect(BOUNDED.plain.reduce((a, b) => a + b)).toBe(10_000);
    expect(BOUNDED.plainMaxOverMean).toBeGreaterThan(2);
  });
});
