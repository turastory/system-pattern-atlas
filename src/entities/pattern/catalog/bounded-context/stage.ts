/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: file cells light up one at
 * a time after a change, red when the compiler reported errors there.
 */
import type { FileCell } from "@/entities/pattern/catalog/bounded-context/simulation";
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

/** A lit cell is red when the change broke it and green (probe) when it compiled. */
export function cellTone(cell: FileCell, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  return cell.errors > 0 ? "fail" : "probe";
}
