/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: after a change lands,
 * file cells light up one at a time, red when the change touched them and green when not.
 */
import { changed, type FileCell } from "@/entities/pattern/catalog/factory-method/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before the change lands; files light up after it. */
export const CHANGE_AT = 0.15;
/** Share of the loop by which every file has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many cells have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < CHANGE_AT) return 0;
  return Math.min(cells, Math.floor(((share - CHANGE_AT) / (ALL_LIT_AT - CHANGE_AT)) * cells) + 1);
}

export function cellTone(cell: FileCell, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  return changed(cell) ? "fail" : "probe";
}

/** Width of a benchmark bar, scaled to the slowest bar and grown in over `share`. */
export function barWidth(ns: number, max: number, full: number, share: number): number {
  const grown = Math.min(1, Math.max(0, (share - CHANGE_AT) / (ALL_LIT_AT - CHANGE_AT)));
  return (ns / max) * full * grown;
}
