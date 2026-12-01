import { describe, expect, it } from "vitest";

import { BPlusTree, compareKeys, type Key } from "@/snippets/b-tree-index/bTree";

function build(keys: readonly Key[], maxKeys = 4, fillfactor = 90) {
  const tree = new BPlusTree<string>({ maxKeys, fillfactor });
  for (const key of keys) tree.insert(key, key.join(":"));
  return tree;
}

const sequential = (n: number) => Array.from({ length: n }, (_, i) => [i + 1] as Key);

/** A fixed shuffle so the test does not depend on a random seed. */
function shuffled(n: number) {
  const keys = sequential(n);
  for (let i = keys.length - 1; i > 0; i -= 1) {
    const j = (i * 7919 + 13) % (i + 1);
    [keys[i], keys[j]] = [keys[j] as Key, keys[i] as Key];
  }
  return keys;
}

describe("compareKeys", () => {
  it("compares column by column and can stop at a prefix", () => {
    expect(compareKeys([1, 5], [1, 7])).toBe(-1);
    expect(compareKeys([2, 1], [1, 9])).toBe(1);
    expect(compareKeys([1, 5], [1, 7], 1)).toBe(0);
  });
});

describe("BPlusTree", () => {
  it("keeps every key sorted across linked leaves, whatever the insert order", () => {
    for (const keys of [sequential(200), shuffled(200)]) {
      const tree = build(keys);
      const all = tree.leaves().flatMap((leaf) => leaf.keys.map((key) => key[0]));
      expect(all).toEqual(sequential(200).map((key) => key[0]));
      const leaves = tree.leaves();
      for (const [i, leaf] of leaves.entries()) {
        expect(leaf.prev).toBe(i === 0 ? null : leaves[i - 1]?.id);
      }
    }
  });

  it("reads one page per level for a point lookup, and the leaves in between for a range", () => {
    const tree = build(sequential(200));
    const point = tree.prefix([150]);
    expect(point.entries.map(([key]) => key[0])).toEqual([150]);
    expect(point.pagesRead).toHaveLength(tree.height);
    const range = tree.range({ key: [100], inclusive: true }, { key: [140], inclusive: false });
    expect(range.entries).toHaveLength(40);
    const leavesRead = range.pagesRead.length - (tree.height - 1);
    expect(leavesRead).toBeLessThanOrEqual(Math.ceil(40 / 3) + 1);
  });

  it("grows by splitting the root, one level at a time", () => {
    const tree = build([]);
    expect(tree.height).toBe(1);
    const heights = new Set<number>();
    for (const key of sequential(300)) {
      tree.insert(key, "");
      heights.add(tree.height);
    }
    expect([...heights]).toEqual([1, 2, 3, 4, 5]);
  });

  it("packs leaves to fillfactor on sequential inserts and leaves gaps on random ones", () => {
    const fill = (tree: BPlusTree<string>) => {
      const leaves = tree.leaves();
      return leaves.reduce((sum, leaf) => sum + leaf.keys.length, 0) / (leaves.length * 10);
    };
    const seq = build(sequential(1000), 10, 90);
    const rand = build(shuffled(1000), 10, 90);
    expect(fill(seq)).toBeGreaterThan(0.85);
    expect(fill(rand)).toBeLessThan(0.8);
    expect(rand.leaves().length).toBeGreaterThan(seq.leaves().length);
  });

  it("uses a leftmost prefix of a composite key, but not a later column alone", () => {
    const keys: Key[] = [];
    for (let customer = 1; customer <= 20; customer += 1) {
      for (let day = 1; day <= 10; day += 1) keys.push([customer, day]);
    }
    const tree = build(shuffled(keys.length).map(([i]) => keys[(i as number) - 1] as Key));

    const customer = tree.prefix([7]);
    expect(customer.entries.map(([key]) => key[1])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(customer.pagesRead.length).toBeLessThan(tree.leaves().length / 4);

    const both = tree.range({ key: [7, 8], inclusive: true }, { key: [7], inclusive: true });
    expect(both.entries.map(([key]) => key.join(":"))).toEqual(["7:8", "7:9", "7:10"]);

    // day = 3 alone: no prefix to descend by, so every leaf is read.
    const byDay = tree.range(null, null).entries.filter(([key]) => key[1] === 3);
    expect(byDay).toHaveLength(20);
    expect(tree.range(null, null).pagesRead.length).toBe(tree.height - 1 + tree.leaves().length);
  });

  it("returns the newest entries of a prefix without sorting (ORDER BY ... DESC LIMIT)", () => {
    const keys: Key[] = [];
    for (let customer = 1; customer <= 20; customer += 1) {
      for (let day = 1; day <= 10; day += 1) keys.push([customer, day]);
    }
    const tree = build(keys);
    const latest = tree.lastWithPrefix([7], 3);
    expect(latest.entries.map(([key]) => key.join(":"))).toEqual(["7:10", "7:9", "7:8"]);
    expect(latest.pagesRead.length).toBeLessThanOrEqual(tree.height + 1);
  });

  it("reports the pages an insert wrote", () => {
    const tree = build(sequential(4));
    expect(tree.insert([5], "5")).toMatchObject({ splits: 1 });
    expect(tree.insert([6], "6").splits).toBe(0);
    expect(tree.insert([6], "6 again").pagesWritten).toHaveLength(1);
  });
});
