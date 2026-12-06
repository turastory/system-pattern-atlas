import { describe, expect, it } from "vitest";

import {
  assignBounded,
  hash32,
  HashRing,
  jumpHash,
  key64,
  moduloNode,
} from "@/snippets/consistent-hashing/ring";

const keys = (n: number) => Array.from({ length: n }, (_, i) => `key-${i}`);
const NODES = ["node-0", "node-1", "node-2", "node-3"];

describe("consistent-hashing ring.ts", () => {
  it("matches the Go snippet on pinned keys", () => {
    expect(hash32("key-0")).toBe(4105692849);
    expect(new HashRing(NODES, 100).nodeFor("key-2")).toBe("node-3");
    expect(key64("key-5")).toBe(10475717905501958117n);
    expect(jumpHash(1n, 10)).toBe(6);
    expect(jumpHash(0xdeadbeefn, 1000)).toBe(285);
  });

  it("moves most keys with mod N when a node joins", () => {
    const ks = keys(20_000);
    const moved = ks.filter((k) => moduloNode(k, NODES) !== moduloNode(k, [...NODES, "node-4"]));
    expect(moved.length / ks.length).toBeGreaterThan(0.75);
  });

  it("moves keys only to the new node on the ring, and back when it leaves", () => {
    const ring = new HashRing(NODES, 100);
    const ks = keys(20_000);
    const before = ks.map((k) => ring.nodeFor(k));
    ring.add("node-4");
    const moved = ks.filter((k, i) => ring.nodeFor(k) !== before[i]);
    for (const k of moved) expect(ring.nodeFor(k)).toBe("node-4");
    expect(moved.length / ks.length).toBeGreaterThan(0.15);
    expect(moved.length / ks.length).toBeLessThan(0.3);
    ring.remove("node-4");
    expect(ks.map((k) => ring.nodeFor(k))).toEqual(before);
  });

  it("walks distinct nodes clockwise", () => {
    const ring = new HashRing(NODES, 50);
    const walk = [...ring.successors("key-1")];
    expect(walk).toHaveLength(4);
    expect(new Set(walk).size).toBe(4);
    expect(walk[0]).toBe(ring.nodeFor("key-1"));
  });

  it("moves jump hash keys only to the new bucket", () => {
    for (const k of keys(5_000)) {
      const a = jumpHash(key64(k), 4);
      const b = jumpHash(key64(k), 5);
      if (a !== b) expect(b).toBe(4);
    }
  });

  it("caps every node with bounded loads", () => {
    const ring = new HashRing(NODES, 20);
    const requests = Array.from({ length: 4_000 }, (_, i) => (i % 2 === 0 ? "hot" : `key-${i}`));
    const result = assignBounded(ring, requests, 1.25);
    expect(Math.max(...result.load.values())).toBeLessThanOrEqual(1_250);
    expect([...result.load.values()].reduce((a, b) => a + b)).toBe(4_000);
    expect(result.displaced).toBeGreaterThan(0);
  });
});
