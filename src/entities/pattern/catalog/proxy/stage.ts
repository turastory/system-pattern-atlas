/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: items light up one at a
 * time between START_AT and ALL_AT of the loop, and bars grow over the same span.
 */

/** Share of the loop before the first item lights up. */
export const START_AT = 0.1;
/** Share of the loop by which every item has lit up. */
export const ALL_AT = 0.8;

/** How many of `items` have lit up at `share` (0 to 1) of the loop. */
export function litCount(items: number, share: number): number {
  if (share < START_AT) return 0;
  return Math.min(items, Math.floor(((share - START_AT) / (ALL_AT - START_AT)) * items) + 1);
}

/** How far a bar has grown (0 to 1) at `share` of the loop. */
export function grown(share: number): number {
  return Math.min(1, Math.max(0, (share - START_AT) / (ALL_AT - START_AT)));
}

/** Where a packet is (0 to 1) along a lane while it travels during [from, to] of the loop. */
export function travel(share: number, from: number, to: number): number | undefined {
  if (share < from || share > to) return undefined;
  return (share - from) / (to - from);
}
