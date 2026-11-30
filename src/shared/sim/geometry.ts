/*
 * Pure geometry for stage diagrams. Every lane is a polyline (curves are sampled), so a
 * packet's position is plain arithmetic: no DOM measuring, and tests can check it.
 */

export type Point = readonly [number, number];

/** SVG path data through `points`. */
export function pathD(points: readonly Point[]): string {
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${round(x)} ${round(y)}`)
    .join("");
}

/** The point at share `t` (0 to 1) of the way along `points`, by length. */
export function pointAt(points: readonly Point[], t: number): Point {
  const first = points[0];
  if (!first) return [0, 0];
  const lengths: number[] = [];
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [x1, y1] = points[index - 1] as Point;
    const [x2, y2] = points[index] as Point;
    const length = Math.hypot(x2 - x1, y2 - y1);
    lengths.push(length);
    total += length;
  }
  let distance = Math.min(1, Math.max(0, t)) * total;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index] ?? 0;
    if (distance <= length || index === lengths.length - 1) {
      const [x1, y1] = points[index] as Point;
      const [x2, y2] = points[index + 1] as Point;
      const share = length === 0 ? 0 : Math.min(1, distance / length);
      return [x1 + (x2 - x1) * share, y1 + (y2 - y1) * share];
    }
    distance -= length;
  }
  return first;
}

/** A cubic Bézier from `from` to `to`, sampled into `steps` segments. */
export function curve(from: Point, c1: Point, c2: Point, to: Point, steps = 16): Point[] {
  return Array.from({ length: steps + 1 }, (_, index): Point => {
    const t = index / steps;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    return [
      a * from[0] + b * c1[0] + c * c2[0] + d * to[0],
      a * from[1] + b * c1[1] + c * c2[1] + d * to[1],
    ];
  });
}

/** A quadratic Bézier (one control point) as the cubic `curve` takes. */
export function quad(from: Point, control: Point, to: Point): [Point, Point, Point, Point] {
  const lerp = (a: Point, b: Point): Point => [
    a[0] + ((b[0] - a[0]) * 2) / 3,
    a[1] + ((b[1] - a[1]) * 2) / 3,
  ];
  return [from, lerp(from, control), lerp(to, control), to];
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
