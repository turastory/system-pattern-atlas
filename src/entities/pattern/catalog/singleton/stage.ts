/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: after the event (requests
 * start, goroutines are released, tests run), marks light up one at a time.
 */

/** Share of the loop before the event lands; marks light up after it. */
export const EVENT_AT = 0.15;
/** Share of the loop by which every mark has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many marks have lit up at `share` (0 to 1) of the loop. */
export function litCount(marks: number, share: number): number {
  if (share < EVENT_AT) return 0;
  return Math.min(marks, Math.floor(((share - EVENT_AT) / (ALL_LIT_AT - EVENT_AT)) * marks) + 1);
}
