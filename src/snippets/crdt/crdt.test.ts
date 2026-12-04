import { describe, expect, it } from "vitest";

import {
  gIncrement,
  gMerge,
  gValue,
  lwwMerge,
  lwwWrite,
  mvMerge,
  mvWrite,
  orAdd,
  orElements,
  orMerge,
  orRemove,
  pnAdd,
  pnMerge,
  pnValue,
  type MvRegister,
  type ORSet,
} from "@/snippets/crdt/crdt";

const EMPTY_SET: ORSet<string> = { adds: [], removed: [] };

describe("GCounter", () => {
  const a = gIncrement(gIncrement({}, "r1"), "r1");
  const b = gIncrement({}, "r2", 3);
  const c = gIncrement({}, "r3");

  it("merges by the larger count per replica", () => {
    expect(gMerge(a, b)).toEqual({ r1: 2, r2: 3 });
    expect(gValue(gMerge(a, b))).toBe(5);
  });

  it("is commutative, associative and idempotent", () => {
    expect(gMerge(a, b)).toEqual(gMerge(b, a));
    expect(gMerge(gMerge(a, b), c)).toEqual(gMerge(a, gMerge(b, c)));
    expect(gMerge(a, a)).toEqual(a);
    expect(gMerge(gMerge(a, b), b)).toEqual(gMerge(a, b));
  });

  it("ignores an older state that arrives late", () => {
    const older = gIncrement({}, "r1");
    expect(gMerge(gMerge({}, a), older)).toEqual(a);
  });

  it("refuses to shrink", () => {
    expect(() => gIncrement({}, "r1", -1)).toThrow();
  });
});

describe("PNCounter", () => {
  it("counts decrements in a second grow-only counter", () => {
    const a = pnAdd({ p: {}, n: {} }, "r1", 7);
    const b = pnAdd(pnAdd({ p: {}, n: {} }, "r2", 3), "r2", -4);
    expect(pnValue(pnMerge(a, b))).toBe(6);
    expect(pnMerge(a, b)).toEqual(pnMerge(b, a));
  });
});

describe("ORSet", () => {
  const start = orAdd(EMPTY_SET, "milk", "a0");

  it("keeps a concurrent add of another element and the remove", () => {
    const bob = orAdd(start, "eggs", "b1");
    const alice = orRemove(start, "milk");
    expect(orElements(orMerge(alice, bob))).toEqual(["eggs"]);
    expect(orMerge(alice, bob)).toEqual(orMerge(bob, alice));
  });

  it("lets an add win over a concurrent remove of the same element", () => {
    const bob = orAdd(start, "milk", "b1");
    const alice = orRemove(start, "milk");
    expect(orElements(orMerge(alice, bob))).toEqual(["milk"]);
  });

  it("can add an element again after a remove it has seen", () => {
    const removed = orRemove(start, "milk");
    expect(orElements(orAdd(removed, "milk", "a1"))).toEqual(["milk"]);
  });

  it("keeps the tombstone after a merge", () => {
    const merged = orMerge(orRemove(start, "milk"), start);
    expect(orElements(merged)).toEqual([]);
    expect(merged.removed).toEqual(["a0"]);
    expect(orMerge(merged, merged)).toEqual(merged);
  });
});

describe("registers", () => {
  it("LWW keeps only the later write", () => {
    const bob = lwwWrite(["milk", "eggs"], 300, "r2");
    const alice = lwwWrite([], 500, "r1");
    expect(lwwMerge(bob, alice).value).toEqual([]);
    expect(lwwMerge(alice, bob)).toBe(lwwMerge(bob, alice));
    expect(lwwMerge(lwwWrite("a", 1, "r1"), lwwWrite("b", 1, "r2")).value).toBe("b");
  });

  it("multi-value register keeps concurrent writes as siblings", () => {
    const start = mvWrite<string[]>([], ["milk"], "r1");
    const bob = mvWrite(start, ["milk", "eggs"], "r2");
    const alice = mvWrite(start, [], "r1");
    const merged: MvRegister<string[]> = mvMerge(alice, bob);
    expect(merged.map((version) => version.value)).toEqual([[], ["milk", "eggs"]]);
    expect(mvMerge(merged, start)).toEqual(merged);
    expect(mvWrite(merged, ["eggs"], "r3")).toEqual([
      { value: ["eggs"], clock: { r1: 2, r2: 1, r3: 1 } },
    ]);
  });
});
