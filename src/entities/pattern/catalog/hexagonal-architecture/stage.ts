import type { Point } from "@/shared/sim/geometry";

/** Geometry shared by the story scenes and the card thumbnail: a hexagon and its ports. */

export interface HexLayout {
  readonly cx: number;
  readonly cy: number;
  /** Distance from the centre to a corner. */
  readonly r: number;
  /** Gap between the hexagon's side and an adapter's near edge. */
  readonly gap: number;
}

/** Corners of a hexagon with flat left and right sides, clockwise from the top left. */
export function hexagonPoints({ cx, cy, r }: HexLayout): Point[] {
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const angle = (Math.PI / 3) * i + Math.PI / 6 + Math.PI;
    return [cx + r * Math.cos(angle) * 0.92, cy + r * Math.sin(angle)] as const;
  });
}

export type Side = "left" | "rightTop" | "rightBottom" | "leftTop" | "leftBottom";

/** Where a port sits on the hexagon's edge, and the way out from it. */
export function portAt(layout: HexLayout, side: Side): { at: Point; out: Point } {
  const { cx, cy, r } = layout;
  const w = r * Math.cos(Math.PI / 6) * 0.92;
  const lean = r * 0.42;
  switch (side) {
    case "left":
      return { at: [cx - w, cy], out: [-1, 0] };
    case "leftTop":
      return { at: [cx - w, cy - lean], out: [-1, 0] };
    case "leftBottom":
      return { at: [cx - w, cy + lean], out: [-1, 0] };
    case "rightTop":
      return { at: [cx + w, cy - lean], out: [1, 0] };
    case "rightBottom":
      return { at: [cx + w, cy + lean], out: [1, 0] };
  }
}

/** Centre of an adapter box of width `w` plugged into the port on `side`. */
export function adapterCentre(layout: HexLayout, side: Side, w: number): Point {
  const { at, out } = portAt(layout, side);
  return [at[0] + out[0] * (layout.gap + w / 2), at[1]];
}

/**
 * One call through the hexagon as a path: from the driving adapter's edge into the core, out to
 * each driven adapter's edge in turn and back, then out to the driving adapter again. Inside the
 * hexagon the path runs on a row below the centre and up or down beside the sides, so it never
 * crosses the core's words.
 */
export function callPath(layout: HexLayout, driver: Side, driven: readonly Side[]): Point[] {
  const hubY = layout.cy + layout.r * 0.52;
  const inset = layout.r * Math.cos(Math.PI / 6) * 0.92 - layout.r * 0.1;
  const legs = (side: Side): Point[] => {
    const { at, out } = portAt(layout, side);
    const innerX = layout.cx + out[0] * inset;
    return [[at[0] + out[0] * layout.gap, at[1]], at, [innerX, at[1]], [innerX, hubY]];
  };
  const hub: Point = [layout.cx, hubY];
  const into = legs(driver);
  const points: Point[] = [...into, hub];
  for (const side of driven) points.push(...legs(side).toReversed(), ...legs(side), hub);
  points.push(...into.toReversed());
  return points;
}
