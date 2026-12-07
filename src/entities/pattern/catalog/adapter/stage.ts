/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: after the SDK swap, file
 * cells light up one at a time, red when the swap changed them and green (probe) when not.
 */
import { changed, type SwapCell } from "@/entities/pattern/catalog/adapter/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before the swap lands; files light up after it. */
export const SWAP_AT = 0.15;
/** Share of the loop by which every file has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many cells have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < SWAP_AT) return 0;
  return Math.min(cells, Math.floor(((share - SWAP_AT) / (ALL_LIT_AT - SWAP_AT)) * cells) + 1);
}

export function cellTone(cell: SwapCell, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  return changed(cell) ? "fail" : "probe";
}

/** Width of a benchmark bar, scaled to the slower of its pair and grown in over `share`. */
export function barWidth(ns: number, pairMax: number, full: number, share: number): number {
  const grown = Math.min(1, Math.max(0, (share - SWAP_AT) / (ALL_LIT_AT - SWAP_AT)));
  return (ns / pairMax) * full * grown;
}
