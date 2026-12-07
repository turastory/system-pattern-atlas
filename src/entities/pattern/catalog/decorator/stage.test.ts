import { describe, expect, it } from "vitest";

import { gridCell, grown, litCount } from "@/entities/pattern/catalog/decorator/stage";

describe("decorator stage", () => {
  it("lights nothing before the start and everything by the end", () => {
    expect(litCount(7, 0.05)).toBe(0);
    expect(litCount(7, 0.1)).toBe(1);
    expect(litCount(7, 0.8)).toBe(7);
    expect(litCount(7, 1)).toBe(7);
  });

  it("grows bars from 0 to 1 over the same span", () => {
    expect(grown(0)).toBe(0);
    expect(grown(0.45)).toBeCloseTo(0.5);
    expect(grown(1)).toBe(1);
  });

  it("fills the grid row by row", () => {
    const grid = { cols: 3, w: 10, h: 5, gap: 2, x: 1, y: 1 };
    expect(gridCell(0, grid)).toEqual({ x: 1, y: 1 });
    expect(gridCell(4, grid)).toEqual({ x: 13, y: 8 });
  });
});
