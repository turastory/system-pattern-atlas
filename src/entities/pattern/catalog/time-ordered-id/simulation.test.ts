import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  fillPercent,
  outOfOrder,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  type Params,
} from "@/entities/pattern/catalog/time-ordered-id/simulation";
import { timestampOf } from "@/snippets/time-ordered-id/timeOrderedId";

const end = (params: Params) => stateAt(run(params), 12);
const layout = (params: Params) => end(params).pages.map((page) => page.map((id) => id.order));

describe("time-ordered id simulation", () => {
  it("appends sequence and steady UUIDv7 keys to full pages in creation order", () => {
    const appended = [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10, 11, 12],
    ];
    expect(layout({ ...DEFAULT_PARAMS, scheme: "sequence" })).toEqual(appended);
    expect(layout(DEFAULT_PARAMS)).toEqual(appended);
    expect(fillPercent(end(DEFAULT_PARAMS), 4)).toBe(100);
  });

  it("scatters UUIDv4 keys over more, emptier pages", () => {
    const params: Params = { ...DEFAULT_PARAMS, scheme: "random" };
    expect(layout(params)).toEqual([
      [8, 10, 11],
      [7, 2],
      [4, 1, 12],
      [6, 3],
      [5, 9],
    ]);
    expect(fillPercent(end(params), 4)).toBe(60);
    expect(end(params).splits).toBe(4);
  });

  it("orders ids from one millisecond at random without a counter", () => {
    const params: Params = { ...DEFAULT_PARAMS, scenario: "burst" };
    expect(layout(params)).toEqual([
      [2, 3, 1, 4],
      [5, 6, 8, 7],
      [9, 10, 11, 12],
    ]);
    expect([...outOfOrder(end(params))].sort((a, b) => a - b)).toEqual([2, 3, 8]);
  });

  it("keeps a node's burst in order with a counter", () => {
    const params: Params = { ...DEFAULT_PARAMS, scheme: "time-counter", scenario: "burst" };
    expect(outOfOrder(end(params)).size).toBe(0);
    expect(fillPercent(end(params), 4)).toBe(100);
  });

  it("puts n3's ids ahead of earlier ones when its clock is 5 ms behind", () => {
    const params: Params = {
      ...DEFAULT_PARAMS,
      scheme: "time-counter",
      scenario: "burst",
      skewMs: -5,
    };
    expect([...outOfOrder(end(params))].sort((a, b) => a - b)).toEqual([5, 10, 12]);
    const first = run(params).ids.find((id) => id.order === 5)!;
    expect(first.node).toBe("n3");
    expect(timestampOf(first.key) - timestampOf(run(params).ids[0]!.key)).toBe(-1);
    expect(layout(params)[0]).toEqual([5, 1, 2]);
  });

  it("feeds the thumbnail the same inserts into both indexes", () => {
    expect(stateAt(run(THUMBNAIL_PARAMS.random), 12).pages).toHaveLength(5);
    expect(stateAt(run(THUMBNAIL_PARAMS.time), 12).pages).toHaveLength(3);
  });
});
