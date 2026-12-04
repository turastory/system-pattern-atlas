import type { RoutedRead } from "@/entities/pattern/catalog/read-replica/simulation";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both place recorded reads
 * on a time strip with one row per server.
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

/** A read that missed recent orders is red; one that saw them all is ink. */
export const readTone = (read: RoutedRead): Tone => (read.behind > 0 ? "fail" : "on");

/** A utilization share as the meter tone: ink up to capacity, red past it. */
export const loadTone = (utilization: number): Tone => (utilization > 1 ? "fail" : "on");

/** A share as a whole percent: "85%". */
export const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** Replay lag in ms as a short label: "0ms", "1.9s". */
export const lagLabel = (ms: number): string =>
  ms < 1_000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
