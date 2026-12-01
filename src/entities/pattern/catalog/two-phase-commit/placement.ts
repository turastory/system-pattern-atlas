import type { Point } from "@/shared/sim/geometry";

/*
 * Keeps the stage's text clear of its lines: every badge and step name is placed at the first
 * candidate spot whose box touches no line, circle or text already on the stage. Placement runs
 * once per run over the whole schedule, so labels don't move while it plays.
 */

export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export type Obstacle =
  /** A stroke from a to b; `pad` is half its width plus any packet riding on it. */
  | { readonly kind: "segment"; readonly a: Point; readonly b: Point; readonly pad: number }
  | { readonly kind: "circle"; readonly c: Point; readonly r: number }
  | { readonly kind: "box"; readonly box: Box };

/**
 * Rough width of a stage label: Hangul is about one em, mono 0.62 em, sans capitals 0.7 em and
 * other sans characters 0.6 em.
 */
export function textWidth(text: string, size: number, mono = false): number {
  let width = 0;
  for (const char of text) {
    if (/[ᄀ-ᇿ㄰-㆏가-힯]/u.test(char)) width += size;
    else if (mono) width += size * 0.62;
    else width += size * (/[A-Z]/.test(char) ? 0.7 : 0.6);
  }
  return width;
}

/** The box of a text drawn with dominant-baseline middle at (x, y). */
export function textBox(
  x: number,
  y: number,
  width: number,
  size: number,
  anchor: "start" | "middle" | "end",
): Box {
  const x0 = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return { x0, y0: y - size * 0.62, x1: x0 + width, y1: y + size * 0.62 };
}

const grow = (box: Box, by: number): Box => ({
  x0: box.x0 - by,
  y0: box.y0 - by,
  x1: box.x1 + by,
  y1: box.y1 + by,
});

function segmentHitsBox(a: Point, b: Point, box: Box): boolean {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.max(1, Math.ceil(length / 0.5));
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    if (x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) return true;
  }
  return false;
}

function circleHitsBox(c: Point, r: number, box: Box): boolean {
  const dx = c[0] - Math.min(Math.max(c[0], box.x0), box.x1);
  const dy = c[1] - Math.min(Math.max(c[1], box.y0), box.y1);
  return dx * dx + dy * dy <= r * r;
}

const boxesMeet = (a: Box, b: Box) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** Whether `box`, grown by `margin`, touches `obstacle`. */
export function hits(box: Box, obstacle: Obstacle, margin: number): boolean {
  switch (obstacle.kind) {
    case "segment":
      return segmentHitsBox(obstacle.a, obstacle.b, grow(box, margin + obstacle.pad));
    case "circle":
      return circleHitsBox(obstacle.c, obstacle.r + margin, box);
    case "box":
      return boxesMeet(grow(box, margin), obstacle.box);
  }
}

/** Obstacles for a polyline drawn as one stroke. */
export function polyline(points: readonly Point[], pad: number): Obstacle[] {
  return points.slice(1).flatMap((b, index): Obstacle[] => {
    const a = points[index];
    return a ? [{ kind: "segment", a, b, pad }] : [];
  });
}

export interface Spot {
  readonly badge: Point | null;
  readonly label: Point;
  readonly anchor: "start" | "end" | "middle";
  /** False when no candidate cleared everything. */
  readonly clear?: boolean;
}

export interface Candidate extends Spot {
  /** The badge circle's radius (0 when the spot has no badge). */
  readonly r: number;
  readonly width: number;
  readonly size: number;
}

/** Whether badge `b` reads after badge `a`: further right, or straight below it. */
export function readsAfter(a: Point, b: Point): boolean {
  return b[0] > a[0] + 0.5 || (Math.abs(b[0] - a[0]) <= 0.5 && b[1] > a[1]);
}

/**
 * Places items in order, each at its first candidate that clears the obstacles, the area and
 * the items placed before it. `own` are obstacles an item's badge may sit on (its own line).
 * Badges keep reading order: each one sits right of (or straight below) the badge before it.
 * An item with no clear candidate takes the one with the fewest hits.
 */
export function placeAll(
  items: readonly {
    readonly candidates: readonly Candidate[];
    readonly own?: readonly Obstacle[];
  }[],
  obstacles: readonly Obstacle[],
  area: Box,
  margin = 2,
): Spot[] {
  const taken: Obstacle[] = [...obstacles];
  let lastBadge: Point | null = null;
  return items.map((item) => {
    const own = new Set(item.own ?? []);
    let best: { candidate: Candidate; score: number } | null = null;
    for (const candidate of item.candidates) {
      const label = textBox(
        candidate.label[0],
        candidate.label[1],
        candidate.width,
        candidate.size,
        candidate.anchor,
      );
      let score =
        label.x0 < area.x0 || label.x1 > area.x1 || label.y0 < area.y0 || label.y1 > area.y1
          ? 5
          : 0;
      if (candidate.badge && lastBadge && !readsAfter(lastBadge, candidate.badge)) score += 100;
      for (const obstacle of taken) {
        if (candidate.width > 0 && hits(label, obstacle, margin)) score += 1;
        if (candidate.badge && !own.has(obstacle)) {
          const [cx, cy] = candidate.badge;
          const r = candidate.r;
          const badgeBox = { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r };
          if (hits(badgeBox, obstacle, 1)) score += 1;
        }
      }
      if (!best || score < best.score) best = { candidate, score };
      if (score === 0) break;
    }
    const chosen = best?.candidate ?? item.candidates[0];
    if (!chosen) return { badge: null, label: [0, 0], anchor: "start", clear: false };
    if (chosen.width > 0) {
      taken.push({
        kind: "box",
        box: textBox(chosen.label[0], chosen.label[1], chosen.width, chosen.size, chosen.anchor),
      });
    }
    if (chosen.badge) {
      taken.push({ kind: "circle", c: chosen.badge, r: chosen.r });
      lastBadge = chosen.badge;
    }
    return {
      badge: chosen.badge,
      label: chosen.label,
      anchor: chosen.anchor,
      clear: best?.score === 0,
    };
  });
}
