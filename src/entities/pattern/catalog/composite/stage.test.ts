import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/composite/recordedRuns";
import { barWidth, litCount, treeRows } from "@/entities/pattern/catalog/composite/stage";

describe("composite stage", () => {
  it("lights no cell before the event and every cell by the end", () => {
    expect(litCount(8, 0.1)).toBe(0);
    expect(litCount(8, 0.15)).toBe(1);
    expect(litCount(8, 0.8)).toBe(8);
  });

  it("grows bars to their share of the largest", () => {
    expect(barWidth(1, 2, 100, 0.1)).toBe(0);
    expect(barWidth(1, 2, 100, 1)).toBe(50);
  });

  it("draws the lab's cart: leaves add up to the recorded totals", () => {
    const leaves = (gift: boolean) => treeRows(gift).filter((row) => row.kind !== "bundle");
    expect(leaves(false)).toHaveLength(RECORDED.totals.beforeComp.count);
    expect(leaves(true)).toHaveLength(RECORDED.totals.kindComp.count);
    expect(treeRows(true)).toHaveLength(RECORDED.totals.kindComp.lines);
    // desk set takes 10% off lamp and mat.
    expect(45000 + 150000 + 50000).toBe(RECORDED.totals.kindComp.price);
  });
});
