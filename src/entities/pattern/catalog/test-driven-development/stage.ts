/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: one cell per commit, toned
 * by its phase, lighting up in order.
 */
import type { Phase } from "@/entities/pattern/catalog/test-driven-development/recordedRuns";
import type { Tone } from "@/shared/sim/palette";

/** A failing test is red, passing code blue, a refactor amber, the list and a test that passed at once ink. */
export const PHASE_TONE: Record<Phase, Tone> = {
  list: "on",
  red: "fail",
  green: "probe",
  refactor: "block",
  test: "on",
};

/** How many of `cells` have lit up at `share` (0 to 1) of the play time. */
export function litCount(cells: number, share: number): number {
  if (share <= 0) return 0;
  return Math.min(cells, Math.floor(share * cells) + 1);
}

/** Left edge of cell `index` of `count` cells spread from `x0` to `x1` with `gap` between. */
export function cellX(index: number, count: number, x0: number, x1: number, gap: number): number {
  const w = (x1 - x0 - gap * (count - 1)) / count;
  return x0 + index * (w + gap);
}

export function cellWidth(count: number, x0: number, x1: number, gap: number): number {
  return (x1 - x0 - gap * (count - 1)) / count;
}
