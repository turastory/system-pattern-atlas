import { describe, expect, it } from "vitest";

import {
  chartX,
  chartY,
  formatValue,
  linePath,
  timeTicks,
} from "@/entities/pattern/catalog/replication-lag/stage";

describe("replication lag stage helpers", () => {
  const chart = { x: 10, y: 20, w: 200, h: 100 };
  const spec = { spanMs: 10_000, max: 5 };

  it("places time and value inside the chart and clamps past its edges", () => {
    expect(chartX(chart, spec, 5_000)).toBe(110);
    expect(chartX(chart, spec, 20_000)).toBe(210);
    expect(chartY(chart, spec, 0)).toBe(120);
    expect(chartY(chart, spec, 10)).toBe(20);
  });

  it("breaks the line where the server reported NULL", () => {
    expect(
      linePath(chart, spec, [
        [0, 0],
        [5_000, 5],
        [6_000, null],
        [10_000, 0],
      ]),
    ).toBe("M10.0 120.0L110.0 20.0M210.0 120.0");
  });

  it("prints values with units and NULL as the server does", () => {
    expect(formatValue(5.1152, "s")).toBe("5.1 s");
    expect(formatValue(21, "s", true)).toBe("21 s");
    expect(formatValue(null, "ms")).toBe("NULL");
    expect(timeTicks(12_000)).toEqual([0, 6_000, 12_000]);
  });
});
