/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: cells that light up one at
 * a time after the event, bars that grow in, and requests that travel along the chain one after
 * another and stop at the handler that answered.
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

/**
 * Position of request `index` of `count` at `share` of the loop, in chain slots: it enters at -1
 * (the sender), moves one slot per step and holds at `stop`. Returns undefined before its turn
 * and once the next request has started.
 */
export function tripPosition(
  index: number,
  count: number,
  stop: number,
  share: number,
): number | undefined {
  const slot = 1 / count;
  const local = (share - index * slot) / slot;
  if (local < 0 || local >= 1) return undefined;
  const travel = Math.min(1, local / 0.6);
  return -1 + travel * (stop + 1);
}
