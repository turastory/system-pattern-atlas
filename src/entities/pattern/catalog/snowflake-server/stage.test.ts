import { describe, expect, it } from "vitest";

import {
  cellColor,
  colX,
  DRIFT_COLOR,
  OUTSIDE_COLOR,
  rowY,
} from "@/entities/pattern/catalog/snowflake-server/stage";
import { GRID } from "@/shared/sim/palette";

describe("snowflake-server stage", () => {
  it("colours a cell by whether it drifted and whether the recipe sets it", () => {
    expect(cellColor(0, 0)).toBe(GRID);
    expect(cellColor(1, 0)).toBe(DRIFT_COLOR);
    expect(cellColor(1 << 9, 9)).toBe(OUTSIDE_COLOR);
  });

  it("splits recipe rows from image rows and spaces the columns", () => {
    expect(rowY(7, 10, 6, 1, 5)).toBe(59);
    expect(rowY(8, 10, 6, 1, 5)).toBe(71);
    expect(colX(2, 10, 20, 5)).toBe(60);
  });
});
