/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both place recorded probes
 * and container starts on a time strip.
 */

/** A time strip: left end, width and the recorded ms window it shows. */
export interface Strip {
  readonly x: number;
  readonly w: number;
  readonly from: number;
  readonly to: number;
}

export const stripX = (strip: Strip, ms: number): number =>
  strip.x +
  (Math.max(0, Math.min(ms - strip.from, strip.to - strip.from)) / (strip.to - strip.from)) *
    strip.w;

/** Items whose first field (ms) falls in the strip's window by `now`. */
export const shown = <T extends readonly [number, ...unknown[]]>(
  items: readonly T[],
  strip: Strip,
  now: number,
): T[] => items.filter((item) => item[0] >= strip.from && item[0] <= Math.min(now, strip.to));

/** Recorded ms as seconds with two decimals: "20.67s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`;
