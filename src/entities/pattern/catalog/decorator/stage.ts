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

/** Top-left corner of cell `index` in a grid filled row by row. */
export function gridCell(
  index: number,
  grid: { cols: number; w: number; h: number; gap: number; x: number; y: number },
): { x: number; y: number } {
  return {
    x: grid.x + (index % grid.cols) * (grid.w + grid.gap),
    y: grid.y + Math.floor(index / grid.cols) * (grid.h + grid.gap),
  };
}
