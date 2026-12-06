import { describe, expect, it } from "vitest";

import {
  axisEnd,
  labelSides,
  laneYs,
  readTone,
  timeX,
  valueSpans,
} from "@/entities/pattern/catalog/cache-aside/stage";

describe("cache-aside stage", () => {
  it("maps run time onto the axis and clamps outside it", () => {
    expect(timeX(1000, 0, 60, 340)).toBe(60);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
    expect(laneYs(3, 50, 150)).toEqual([50, 100, 150]);
    expect(axisEnd(4150)).toEqual({ value: "4.2", unit: "s" });
    expect(axisEnd(18)).toEqual({ value: "18", unit: "ms" });
  });

  it("splits a cached value at the database change: fresh before, stale after", () => {
    const change = { at: 500, value: "1107" };
    expect(
      valueSpans(
        "redis",
        [
          { at: 0, value: "1007" },
          { at: 2100, value: "1107" },
        ],
        3000,
        change,
      ).map((span) => [span.from, span.to, span.label, span.tone]),
    ).toEqual([
      [0, 500, "1007", "on"],
      [500, 2100, "1007", "fail"],
      [2100, 3000, "1107", "probe"],
    ]);
    expect(valueSpans("redis", [{ at: 0, value: null }], 10, change)).toEqual([]);
    expect(readTone("1007", 400, change)).toBe("on");
    expect(readTone("1007", 600, change)).toBe("fail");
    expect(readTone("1107", 600, change)).toBe("probe");
  });

  it("puts a label below when it would overlap one already placed", () => {
    expect(
      labelSides(
        [
          { x: 100, width: 40, above: 30, below: 58 },
          { x: 110, width: 40, above: 30, below: 58 },
          { x: 200, width: 40, above: 30, below: 58 },
        ],
        10,
      ),
    ).toEqual(["above", "below", "above"]);
  });

  it("checks labels on the next lane too", () => {
    expect(
      labelSides(
        [
          { x: 100, width: 40, above: 30, below: 58 },
          { x: 110, width: 40, above: 30, below: 58 },
          { x: 120, width: 40, above: 62, below: 90 },
        ],
        10,
      ),
    ).toEqual(["above", "below", "below"]);
  });

  it("moves a placed label when both sides of a later one are taken", () => {
    // R's SELECT above, W's UPDATE above, then R's SET overlaps SELECT above and UPDATE below R.
    expect(
      labelSides(
        [
          { x: 95, width: 66, above: 32, below: 62 },
          { x: 88, width: 36, above: 70, below: 100 },
          { x: 109, width: 48, above: 32, below: 62 },
        ],
        10,
      ),
    ).toEqual(["above", "below", "below"]);
  });
});
