import { describe, expect, it } from "vitest";

import { MOVED } from "@/entities/pattern/catalog/consistent-hashing/simulation";
import {
  moduloSample,
  NEW_NODE,
  onRing,
  percent,
  ringSample,
  SAMPLE_KEYS,
} from "@/entities/pattern/catalog/consistent-hashing/stage";

describe("consistent-hashing stage", () => {
  it("moves sample keys only to the new node on the ring", () => {
    const sample = ringSample(1);
    expect(sample.points).toHaveLength(5);
    const moved = sample.keys.filter((key) => key.before !== key.after);
    expect(moved.length).toBeGreaterThan(0);
    for (const key of moved) expect(key.after).toBe(NEW_NODE);
    expect(new Set(moved.map((key) => key.before))).toEqual(new Set(["node-3"]));
  });

  it("moves most sample keys with mod N, like the recorded run", () => {
    const moved = moduloSample().filter(Boolean).length;
    expect(moved / SAMPLE_KEYS.length).toBeGreaterThan(0.6);
    expect(MOVED.modulo).toBeGreaterThan(0.6);
  });

  it("draws clockwise from the top", () => {
    expect(onRing(0, 0, 10, 0).map(Math.round)).toEqual([0, -10]);
    expect(onRing(0, 0, 10, 0.25).map(Math.round)).toEqual([10, 0]);
    expect(percent(0.797)).toBe("79.7%");
  });
});
