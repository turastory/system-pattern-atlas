/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: after the change lands,
 * cells light up one at a time, red when the change touched an existing file and blue when it
 * added something new or left a file alone.
 */
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before the change lands; cells light up after it. */
export const CHANGE_AT = 0.15;
/** Share of the loop by which every cell has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many of `cells` have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < CHANGE_AT) return 0;
  return Math.min(cells, Math.floor(((share - CHANGE_AT) / (ALL_LIT_AT - CHANGE_AT)) * cells) + 1);
}

/** Red for an edit to existing code, blue for something new; nothing until lit. */
export function editTone(isExisting: boolean, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  return isExisting ? "fail" : "probe";
}
