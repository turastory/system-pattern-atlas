import { describe, expect, it } from "vitest";

import {
  HEAP,
  LEAVES,
  run,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/covering-index/simulation";

const path = (scenario: Parameters<typeof run>[0]) =>
  run(scenario).reads.map((read) => `${read.structure}:${read.page}`);

describe("covering index simulation", () => {
  it("lays the heap out in insert order and the index by customer", () => {
    expect(HEAP.map((page) => page.map((row) => row.id))).toEqual([
      [5, 9, 2, 11],
      [7, 1, 12, 4],
      [8, 3, 10, 6],
    ]);
    expect(LEAVES[1]?.map((row) => `${row.customer}${row.id}`)).toEqual(["B2", "B5", "B8", "B11"]);
  });

  it("reads the heap for every match when the index lacks amount", () => {
    expect(path("index-scan")).toEqual([
      "root:0",
      "leaf:1",
      "heap:0",
      "heap:0",
      "heap:2",
      "heap:0",
    ]);
    expect(run("index-scan").heapFetches).toBe(0);
  });

  it("stops at the leaf when the index has amount and the pages are all-visible", () => {
    expect(path("covering")).toEqual(["root:0", "leaf:1"]);
    expect(run("covering").heapFetches).toBe(0);
  });

  it("reads every leaf when the condition is on the INCLUDE column", () => {
    expect(path("by-payload")).toEqual(["root:0", "leaf:0", "leaf:1", "leaf:2"]);
  });

  it("still checks the heap for every match before VACUUM, and only the changed page after", () => {
    expect(run("vm-empty")).toMatchObject({ heapFetches: 4, allVisible: [false, false, false] });
    expect(path("vm-empty")).toEqual(path("index-scan"));
    expect(run("vm-one-changed")).toMatchObject({
      heapFetches: 1,
      allVisible: [true, true, false],
    });
    expect(path("vm-one-changed")).toEqual(["root:0", "leaf:1", "heap:2"]);
  });

  it("loops the thumbnail over the longer run", () => {
    expect(THUMBNAIL_SCENARIO.reads).toBe(run("index-scan").reads.length);
  });
});
