import { describe, expect, it } from "vitest";

import { ClusteredTable, HeapTable, type Row } from "@/snippets/clustered-index/clusteredTable";

const INSERT_ORDER = [5, 9, 2, 11, 7, 1, 12, 4, 8, 3, 10, 6];
const row = (id: number): Row => ({ id, customer: "ABC"[(id - 1) % 3]! });
const ids = (pages: readonly (readonly Row[])[]) => pages.map((page) => page.map((r) => r.id));

function filled<T extends { insert(row: Row): void }>(table: T, order = INSERT_ORDER): T {
  for (const id of order) table.insert(row(id));
  return table;
}

describe("HeapTable", () => {
  it("keeps rows in insert order, so an id range reads a heap page per row", () => {
    const heap = filled(new HeapTable(4));
    expect(ids(heap.heapPages())).toEqual([
      [5, 9, 2, 11],
      [7, 1, 12, 4],
      [8, 3, 10, 6],
    ]);
    const { reads } = heap.rangeById(5, 7);
    expect(reads.map((read) => `${read.structure}:${read.page}`)).toEqual([
      "pk-index:0",
      "heap:0",
      "heap:2",
      "heap:1",
    ]);
  });

  it("sorts once on CLUSTER and puts later rows at the end", () => {
    const heap = filled(new HeapTable(4));
    expect(heap.pagesWith((r) => r.customer === "B")).toEqual([0, 2]);
    heap.cluster((a, b) => a.customer.localeCompare(b.customer) || a.id - b.id);
    expect(heap.pagesWith((r) => r.customer === "B")).toEqual([1]);
    for (const id of [13, 14, 15]) heap.insert(row(id));
    expect(heap.pagesWith((r) => r.customer === "B")).toEqual([1, 3]);
  });
});

describe("ClusteredTable", () => {
  it("stores rows sorted by id in the leaves whatever the insert order", () => {
    const table = filled(new ClusteredTable(4));
    expect(ids(table.leafPages())).toEqual([
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10, 11, 12],
    ]);
    expect(table.rangeById(5, 7).reads.map((read) => read.structure)).toEqual([
      "primary-root",
      "primary-leaf",
    ]);
  });

  it("looks each row up again by primary key unless the query needs only (customer, id)", () => {
    const table = filled(new ClusteredTable(4));
    expect(table.bySecondary("B", true).reads).toHaveLength(1);
    const lookup = table.bySecondary("B", false);
    expect(lookup.rows.map((r) => r.id)).toEqual([2, 5, 8, 11]);
    expect(lookup.reads).toHaveLength(1 + 4 * 2);
    expect(
      lookup.reads.filter((read) => read.structure === "primary-leaf").map((read) => read.page),
    ).toEqual([0, 1, 1, 2]);
  });

  it("appends ascending ids and splits scrambled ones into emptier leaves", () => {
    const ascending = filled(new ClusteredTable(4), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(ascending.leafPages()).toHaveLength(3);
    const scrambled = filled(new ClusteredTable(4), [8, 3, 11, 6, 1, 10, 4, 12, 2, 7, 9, 5]);
    expect(ids(scrambled.leafPages())).toEqual([
      [1, 2, 3],
      [4, 5, 6, 7],
      [8, 9, 10],
      [11, 12],
    ]);
    expect(scrambled.splits()).toBe(3);
  });
});
