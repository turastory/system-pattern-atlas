import { describe, expect, it } from "vitest";

import {
  adapterCentre,
  callPath,
  hexagonPoints,
  portAt,
  type HexLayout,
} from "@/entities/pattern/catalog/hexagonal-architecture/stage";

const LAYOUT: HexLayout = { cx: 176, cy: 110, r: 60, gap: 14 };

describe("hexagonal-architecture stage", () => {
  it("draws six corners around the centre", () => {
    const points = hexagonPoints(LAYOUT);
    expect(points).toHaveLength(6);
    const xs = points.map((p) => p[0]);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(2 * LAYOUT.cx, 5);
  });

  it("puts left ports on the left side and right ports on the right", () => {
    expect(portAt(LAYOUT, "left").at[0]).toBeLessThan(LAYOUT.cx);
    expect(portAt(LAYOUT, "rightTop").at[0]).toBeGreaterThan(LAYOUT.cx);
    expect(portAt(LAYOUT, "rightTop").at[1]).toBeLessThan(portAt(LAYOUT, "rightBottom").at[1]);
    expect(adapterCentre(LAYOUT, "left", 60)[0]).toBeLessThan(portAt(LAYOUT, "left").at[0] - 30);
  });

  it("starts and ends a call at the driving adapter and passes the centre", () => {
    const path = callPath(LAYOUT, "left", ["rightTop", "rightBottom"]);
    expect(path[0]).toEqual(path.at(-1));
    expect(path[0]).toEqual([portAt(LAYOUT, "left").at[0] - LAYOUT.gap, LAYOUT.cy]);
    // The core's words sit around the centre; the path stays below them inside the hexagon.
    const inside = path.filter((p) => Math.abs(p[0] - LAYOUT.cx) < 30);
    for (const p of inside) expect(p[1]).toBeGreaterThan(LAYOUT.cy + 20);
  });
});
