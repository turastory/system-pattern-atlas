/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: the scene's event lands at
 * CHANGE_AT, then marks light up one at a time until ALL_LIT_AT.
 */

/** Share of the loop before the event lands; marks light up after it. */
export const CHANGE_AT = 0.15;
/** Share of the loop by which every mark has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many of `marks` have lit up at `share` (0 to 1) of the loop. */
export function litCount(marks: number, share: number): number {
  if (share < CHANGE_AT) return 0;
  return Math.min(marks, Math.floor(((share - CHANGE_AT) / (ALL_LIT_AT - CHANGE_AT)) * marks) + 1);
}

/** Vertical centre of row `index` of `count` rows spread between `top` and `bottom`. */
export function rowY(index: number, count: number, top: number, bottom: number): number {
  return top + ((bottom - top) * (index + 0.5)) / count;
}
