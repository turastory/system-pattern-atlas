import { describe, expect, it } from "vitest";

import {
  center,
  edgeEnd,
  edgePath,
  SCENE_GRID,
  shownCount,
} from "@/entities/pattern/catalog/conways-law/stage";

describe("conways-law stage", () => {
  it("places domains in columns and layers in rows", () => {
    expect(center(SCENE_GRID, "catalog/ui")).toEqual({ x: 52, y: 58 });
    expect(center(SCENE_GRID, "payment/db")).toEqual({ x: 216, y: 162 });
  });

  it("draws neighbours straight and bends around a skipped node", () => {
    expect(edgePath(SCENE_GRID, ["order/ui", "order/api"])).toBe("M134 70 L134 98");
    expect(edgePath(SCENE_GRID, ["order/api", "catalog/api"])).toBe("M105 110 L81 110");
    expect(edgePath(SCENE_GRID, ["payment/api", "catalog/api"])).toContain("Q");
    expect(edgePath(SCENE_GRID, ["catalog/ui", "catalog/db"])).toContain("Q");
    expect(edgeEnd(SCENE_GRID, ["order/ui", "order/api"])).toEqual({ x: 134, y: 98 });
  });

  it("shows no edge before the start and every edge by the end", () => {
    expect(shownCount(9, 0.1)).toBe(0);
    expect(shownCount(9, 0.15)).toBe(1);
    expect(shownCount(9, 0.75)).toBe(9);
  });
});
