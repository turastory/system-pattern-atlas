import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/extraneous-fetching/recordedRuns";
import {
  GRID,
  grouped,
  ratioText,
  shortPlan,
} from "@/entities/pattern/catalog/extraneous-fetching/stage";

describe("extraneous-fetching stage", () => {
  it("draws the thumbnail from the recorded row counts", () => {
    expect(GRID.fetchedRows).toBe(RECORDED.names.onClient.rows);
    expect(GRID.keptRows).toBe(RECORDED.names.inCategory.rows);
  });

  it("formats numbers and plans for labels", () => {
    expect(grouped(10_458_894)).toBe("10,458,894");
    expect([ratioText(5258.4), ratioText(13.33), ratioText(2.277)]).toEqual([
      "5,258",
      "13.3",
      "2.28",
    ]);
    expect(shortPlan(RECORDED.names.inCategory.plan)).toBe("SEARCH products USING COVERING INDEX");
  });
});
