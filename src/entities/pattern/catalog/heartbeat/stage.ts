/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both place recorded
 * heartbeats on a time strip and show the silence since the last one.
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

/** Heartbeats received by `now` inside the strip's window. */
export const shownArrivals = (arrivals: readonly number[], strip: Strip, now: number): number[] =>
  arrivals.filter((at) => at >= strip.from && at <= Math.min(now, strip.to));

/** Time since the last heartbeat received by `now`, or 0 before any. */
export function silenceAt(arrivals: readonly number[], now: number): number {
  let last: number | null = null;
  for (const at of arrivals) if (at <= now) last = at;
  return last === null ? 0 : now - last;
}

/** Recorded ms as seconds with two decimals: "0.30s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`;
