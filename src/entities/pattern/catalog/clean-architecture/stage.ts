import {
  RETESTS,
  RING,
  type CleanPackage,
  type RetestName,
} from "@/entities/pattern/catalog/clean-architecture/recordedRuns";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";

/** Geometry and colouring shared by the story scenes and the card thumbnail. */

export interface RingLayout {
  readonly cx: number;
  readonly cy: number;
  /** Outer radius of the four circles, innermost first. */
  readonly radii: readonly [number, number, number, number];
}

/** Angle (degrees, 0 = right, clockwise) at which each package sits in its circle. */
const ANGLE: Record<CleanPackage, number> = {
  entity: 0,
  usecase: -90,
  "adapter/gateway": 0,
  "adapter/controller": 180,
  "adapter/presenter": 90,
  "framework/web": -135,
};

/** Centre of a package's dot: the middle of its circle's band, at its angle. */
export function packageAt(layout: RingLayout, pkg: CleanPackage): Point {
  const ring = RING[pkg];
  if (ring === 0) return [layout.cx, layout.cy];
  const r = (layout.radii[ring] + layout.radii[ring - 1]!) / 2;
  const a = (ANGLE[pkg] * Math.PI) / 180;
  return [layout.cx + r * Math.cos(a), layout.cy + r * Math.sin(a)];
}

/** Share of a beat before the edit lands, and by which every rerun package has lit up. */
export const EDIT_AT = 0.2;
export const ALL_LIT_AT = 0.75;

/**
 * Tone of a package at `share` (0 to 1) of a retest beat: the edited one turns `fail` when the
 * edit lands, the others that reran turn `block` one after another, the rest stay unset.
 */
export function packageTone(run: RetestName, pkg: string, share: number): Tone | undefined {
  const { changed, reran } = RETESTS[run];
  if (share < EDIT_AT) return undefined;
  if (pkg === changed) return "fail";
  const others = (reran as readonly string[]).filter((name) => name !== changed);
  const index = others.indexOf(pkg);
  if (index < 0) return undefined;
  const step = (ALL_LIT_AT - EDIT_AT) / (others.length + 1);
  return share >= EDIT_AT + step * (index + 1) ? "block" : undefined;
}
