import type { Probe } from "@/entities/pattern/catalog/active-passive/simulation";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both place recorded probes
 * on a time strip and colour them the same way.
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

/** A probe the primary answered is ink; a missed one is red. */
export const probeTone = (probe: Probe): Tone => (probe.ok ? "on" : "fail");

/** Recorded ms as seconds with two decimals: "0.90s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`;

/** Width of a bar for `value` out of `max`, at share `grow` (0 to 1) of its animation. */
export const barWidth = (value: number, max: number, w: number, grow: number): number =>
  max <= 0 ? 0 : (Math.max(0, value) / max) * w * Math.min(1, Math.max(0, grow));
