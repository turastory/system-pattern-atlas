import { describe, expect, it } from "vitest";

import { LONG, quarter, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/mttr/simulation";
import { linX, logX, minutes, running, THUMB } from "@/entities/pattern/catalog/mttr/stage";

describe("mttr stage", () => {
  it("keeps the thumbnail's incidents equal to the recorded quarter", () => {
    const q = quarter(LONG.quarter);
    expect(THUMB.values).toEqual(q.values);
    const end = running(THUMB.values, THUMB.values.length);
    expect(end.mean).toBeCloseTo(q.summary.mean, 2);
    expect(end.median).toBeCloseTo(q.summary.median, 3);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
  });

  it("places values and formats labels", () => {
    expect(logX(10, 1, 100, 0, 100)).toBeCloseTo(50);
    expect(logX(1000, 1, 100, 0, 100)).toBe(100);
    expect(linX(50, 100, 0, 200)).toBe(100);
    expect(running([1, 2, 30], 2)).toEqual({ mean: 1.5, median: 1.5 });
    expect(minutes(304.675)).toBe("304.7");
  });
});
