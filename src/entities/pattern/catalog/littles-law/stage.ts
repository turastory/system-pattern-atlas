/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: bars grow from zero over
 * the first part of the loop, and the λW mark lands once its bar has grown.
 */

/** Share of the loop at which bars start to grow. */
export const GROW_FROM = 0.1;
/** Share of the loop by which every bar has grown. */
export const GROW_UNTIL = 0.45;

/** How far (0 to 1) a bar has grown at `share` of the loop; `delay` staggers rows. */
export function grown(share: number, delay = 0): number {
  const start = GROW_FROM + delay;
  return Math.min(1, Math.max(0, (share - start) / (GROW_UNTIL - GROW_FROM)));
}

/** Position of `value` on a linear scale of `width` from `x0`, capped at the end. */
export function linearX(value: number, max: number, x0: number, width: number): number {
  return x0 + (width * Math.min(value, max)) / max;
}

/** Position of `ms` on a log scale from `min` to `max` ms. */
export function logX(ms: number, min: number, max: number, x0: number, width: number): number {
  const clamped = Math.min(Math.max(ms, min), max);
  return x0 + (width * Math.log10(clamped / min)) / Math.log10(max / min);
}
