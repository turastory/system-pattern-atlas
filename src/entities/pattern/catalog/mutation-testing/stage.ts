/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: mutants light up one at a
 * time in source order, grey when a test killed them and red when they survived.
 */
import type { MutantStatus } from "@/entities/pattern/catalog/mutation-testing/recordedRuns";
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before the first cell lights up. */
export const START_AT = 0.1;
/** Share of the loop by which every cell has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many of `cells` have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < START_AT) return 0;
  return Math.min(cells, Math.floor(((share - START_AT) / (ALL_LIT_AT - START_AT)) * cells) + 1);
}

export function mutantTone(status: MutantStatus): Tone {
  return status === "Survived" ? "fail" : status === "Ignored" ? "probe" : "on";
}

/** x of cell `slot` in a row of `count` cells from `x0`, squeezed to end before `xMax`. */
export function cellX(x0: number, slot: number, count: number, xMax: number): number {
  const step = Math.min(12, (xMax - x0 - 9) / Math.max(1, count - 1));
  return x0 + slot * step;
}

/** A code line cut to fit the code column. */
export function shortCode(code: string, max = 38): string {
  return code.length <= max ? code : `${code.slice(0, max - 3)}...`;
}
