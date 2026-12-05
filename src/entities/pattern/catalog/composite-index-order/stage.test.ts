import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/composite-index-order/simulation";
import {
  entryStates,
  failedColumn,
  keyOf,
  leafLefts,
  stepAt,
} from "@/entities/pattern/catalog/composite-index-order/stage";

describe("composite index order stage", () => {
  it("centres leaves", () => {
    expect(leafLefts(6, 52, 6, 176)).toEqual([5, 63, 121, 179, 237, 295]);
  });

  it("steps through a run and holds the last step", () => {
    const trace = run("eq-first");
    expect(stepAt(trace, 0, 700).step.kind).toBe("seek");
    expect(stepAt(trace, 1_500, 700)).toMatchObject({ index: 2, ended: false });
    expect(stepAt(trace, 2_100, 700)).toMatchObject({ index: 2, ended: true });
  });

  it("marks entries kept or dropped as they are read", () => {
    const trace = run("range-first");
    const states = entryStates(trace, trace.steps.length);
    expect(states.filter((state) => state === "kept")).toHaveLength(2);
    expect(states.filter((state) => state === "dropped")).toHaveLength(2);
    const dropped = trace.entries[states.indexOf("dropped")]!;
    expect(keyOf(trace.index, dropped)).toBe("2,5,1");
    expect(failedColumn("range-first", dropped)).toBe("status");
  });
});
