/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: after the event (a setting
 * added, a build started), cells light up one at a time and bars grow in.
 */

/** Share of the loop before the event lands; cells light up after it. */
export const EVENT_AT = 0.15;
/** Share of the loop by which every cell has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many cells have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < EVENT_AT) return 0;
  return Math.min(cells, Math.floor(((share - EVENT_AT) / (ALL_LIT_AT - EVENT_AT)) * cells) + 1);
}

/** Width of a bar scaled to the largest value, grown in over `share`. */
export function barWidth(value: number, max: number, full: number, share: number): number {
  const grown = Math.min(1, Math.max(0, (share - EVENT_AT) / (ALL_LIT_AT - EVENT_AT)));
  return (value / max) * full * grown;
}
