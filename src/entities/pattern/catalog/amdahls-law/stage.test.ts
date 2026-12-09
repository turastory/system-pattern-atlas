import { describe, expect, it } from "vitest";

import { chartX, chartY, linePath, revealed } from "@/entities/pattern/catalog/amdahls-law/stage";

const frame = { x0: 0, x1: 150, y0: 100, y1: 0, maxN: 16, maxY: 10 };

describe("amdahls-law stage", () => {
  it("maps processors and speedup onto the plot", () => {
    expect(chartX(1, frame)).toBe(0);
    expect(chartX(16, frame)).toBe(150);
    expect(chartY(0, frame)).toBe(100);
    expect(chartY(5, frame)).toBe(50);
    expect(chartY(20, frame)).toBe(0);
  });

  it("draws a path through the points", () => {
    expect(
      linePath(
        [
          { n: 1, speedup: 1 },
          { n: 16, speedup: 10 },
        ],
        frame,
      ),
    ).toBe("M0,90 L150,0");
  });

  it("reveals the chart from n = 1 to maxN over half the loop", () => {
    expect(revealed(0, 16)).toBe(1);
    expect(revealed(0.25, 16)).toBeCloseTo(8.5);
    expect(revealed(0.9, 16)).toBe(16);
  });
});
