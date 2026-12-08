/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: published versions sit in a
 * row of chips, appear one at a time, then the range bracket and the chosen version show.
 */

/** Share of the loop by which every published chip has appeared. */
export const PUBLISHED_AT = 0.45;
/** Share of the loop at which the chosen version and the consumer's result show. */
export const CHOSEN_AT = 0.65;

/** How many of `count` chips are visible at `share` (0 to 1) of the loop. */
export function shownCount(count: number, share: number): number {
  return Math.min(count, Math.floor((share / PUBLISHED_AT) * count) + 1);
}

/** Left edge and width of chip `index` of `count` chips laid out between `left` and `right`. */
export function chipBox(
  index: number,
  count: number,
  left: number,
  right: number,
  gap = 6,
): { readonly x: number; readonly w: number } {
  const w = (right - left - gap * (count - 1)) / count;
  return { x: left + index * (w + gap), w };
}
