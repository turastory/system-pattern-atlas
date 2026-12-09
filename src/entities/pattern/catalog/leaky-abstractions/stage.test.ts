import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/leaky-abstractions/recordedRuns";
import { filledCells, GRID } from "@/entities/pattern/catalog/leaky-abstractions/stage";

describe("leaky-abstractions stage", () => {
  it("draws the thumbnail from the largest recorded matrix", () => {
    const largest = RECORDED.sums.at(-1)!;
    expect([GRID.rowsUs, GRID.columnsUs]).toEqual([largest.rowsUs, largest.columnsUs]);
  });

  it("fills a grid along rows or down columns", () => {
    expect(filledCells(2, 0.5, "rows")).toEqual([
      [true, true],
      [false, false],
    ]);
    expect(filledCells(2, 0.5, "columns")).toEqual([
      [true, false],
      [true, false],
    ]);
  });
});
