/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: a time strip for the
 * recorded polls and lookups, and the loop clock that replays a recorded window.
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

/** Items whose time is inside the strip's window and not after `now`. */
export const shown = <T extends readonly [number, ...unknown[]]>(
  items: readonly T[],
  strip: Strip,
  now: number,
): T[] => items.filter((item) => item[0] >= strip.from && item[0] <= Math.min(now, strip.to));

/** Recorded ms as seconds with two decimals: "5.96s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`;

/** Recorded ms at loop time `time` for a window played `slow` times as fast (below 1 is slower). */
export const recordedAt = (window: { from: number; slow: number }, time: number): number =>
  window.from + time / window.slow;
