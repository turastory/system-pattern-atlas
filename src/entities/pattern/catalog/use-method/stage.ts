import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts.
 */

/**
 * The first 20 reads (100 ms apart) of us/cpu-steady and us/cpu-burst: CPU used in the 100 ms
 * before each read as a share of the 1-CPU quota, and the CFS periods throttled in that time.
 * A read can pass 1: a 100 ms read that straddles two 100 ms quota periods holds use from both.
 */
export const THUMB = {
  steady: [
    0.577, 0.591, 0.592, 0.568, 0.599, 0.585, 0.57, 0.595, 0.575, 0.585, 0.602, 0.57, 0.586, 0.601,
    0.575, 0.578, 0.601, 0.577, 0.579, 0.597,
  ],
  burst: [
    0.584, 0.007, 1.378, 0.225, 1.039, 0.57, 0.086, 1.487, 0.038, 1.031, 0.579, 0.098, 1.417, 0.096,
    1.032, 0.577, 0.002, 1.437, 0.169, 1.038,
  ],
  burstThrottled: [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0],
} as const;

/** Busy CPU is ink, throttling and waiting the saturation colour, errors red. */
export const BUSY = INK;
export const IDLE_BAR = FAINT;
export const SATURATED = STATE.block.strong;
export const ERROR = STATE.fail.strong;
export const WIDE = STATE.probe.strong;

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/** A ratio as a percentage with one decimal: 0.3966 becomes "39.7%". */
export function pct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

/** Bytes as MiB with no decimals: 67108864 becomes "64MiB". */
export function mib(bytes: number): string {
  return `${Math.round(bytes / 1024 / 1024)}MiB`;
}

/** SVG path through points. */
export function path(points: readonly (readonly [number, number])[]): string {
  return points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join("");
}
