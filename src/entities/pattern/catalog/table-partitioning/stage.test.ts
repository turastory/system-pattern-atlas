import { describe, expect, it } from "vitest";

import {
  ROWS_PER_PARTITION,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/table-partitioning/simulation";
import {
  count,
  mb,
  msLabel,
  THUMB_ROWS,
} from "@/entities/pattern/catalog/table-partitioning/stage";

describe("table-partitioning stage", () => {
  it("keeps the thumbnail's rows equal to the recorded load", () => {
    expect([...THUMB_ROWS]).toEqual(ROWS_PER_PARTITION);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_800);
  });

  it("formats labels", () => {
    expect(count(254795)).toBe("254,795");
    expect(mb(41956304)).toBe("42.0");
    expect(mb(177960)).toBe("0.2");
    expect(msLabel(9.314)).toBe("9.31");
  });
});
