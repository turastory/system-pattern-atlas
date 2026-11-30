import { describe, expect, it } from "vitest";

import { curve, pathD, pointAt, quad } from "@/shared/sim/geometry";

describe("stage geometry", () => {
  it("finds points along a polyline by length", () => {
    const lane = [
      [0, 0],
      [100, 0],
      [100, 100],
    ] as const;
    expect(pointAt(lane, 0)).toEqual([0, 0]);
    expect(pointAt(lane, 0.25)).toEqual([50, 0]);
    expect(pointAt(lane, 0.75)).toEqual([100, 50]);
    expect(pointAt(lane, 2)).toEqual([100, 100]);
  });

  it("samples curves through their ends", () => {
    const points = curve([0, 0], [0, 50], [100, 50], [100, 0], 4);
    expect(points).toHaveLength(5);
    expect(points[0]).toEqual([0, 0]);
    expect(points[4]).toEqual([100, 0]);
    expect(points[2]).toEqual([50, 37.5]);
  });

  it("turns a quadratic control point into the cubic one curve takes", () => {
    expect(quad([0, 0], [30, 30], [60, 0])).toEqual([
      [0, 0],
      [20, 20],
      [40, 20],
      [60, 0],
    ]);
    expect(
      pathD([
        [0, 0],
        [1.234, 2],
      ]),
    ).toBe("M0 0L1.2 2");
  });
});
