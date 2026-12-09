import { INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_ATTEMPTS instead of replaying the model so the catalog does not run it; stage.test.ts
 * checks these numbers against the replay.
 */

/** Attempts per second in each 100 ms window of the first 6 s of runs "now" and "jitter". */
export const THUMB_ATTEMPTS = {
  now: [
    300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 1650, 4650, 7650, 10_650, 13_650, 16_650,
    19_650, 22_650, 25_650, 28_650, 10_050, 15_650, 18_650, 21_650, 24_650, 27_650, 30_650, 33_650,
    36_650, 39_650, 42_650, 45_650, 48_650, 51_650, 54_650, 57_650, 60_650, 63_650, 66_650, 69_650,
    72_650, 75_650, 78_650, 81_650, 84_650, 87_650, 90_650, 93_650, 96_650, 99_650, 102_650,
    105_650, 108_650, 111_650, 114_650, 117_650, 120_650, 123_650, 126_650, 129_650,
  ],
  jitter: [
    300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 800, 1350, 1570, 1630, 1930, 1800, 1970, 2250,
    1970, 2060, 1340, 990, 710, 580, 550, 390, 430, 380, 320, 310, 300, 300, 300, 300, 300, 300,
    300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300,
    300, 300, 300, 300, 300,
  ],
} as const satisfies Record<"now" | "jitter", readonly number[]>;

/** Time axis of the scenes and the thumbnail, and the outage every run but "long" has. */
export const AXIS_MS = 6_000;
export const OUTAGE_MS = [1_000, 2_000] as const;

/** Log scale for attempts per second: LOG_MIN at the bottom, LOG_MAX at the top. */
export const LOG_MIN = 100;
export const LOG_MAX = 1_000_000;

/** Height of a bar for `value` on a log axis `height` tall, at least `min`. */
export function logHeight(value: number, height: number, min = 0.8): number {
  if (value <= LOG_MIN) return min;
  const share = Math.log10(Math.min(value, LOG_MAX) / LOG_MIN) / Math.log10(LOG_MAX / LOG_MIN);
  return Math.max(min, share * height);
}

/** x of run time `ms` on an axis from x0 to x1 over [0, axisMs], clamped. */
export function timeX(ms: number, x0: number, x1: number, axisMs = AXIS_MS): number {
  return x0 + (Math.min(Math.max(ms, 0), axisMs) / axisMs) * (x1 - x0);
}

/** Bar colour: amber above the server's capacity, ink at or below it. */
export function attemptColor(perSec: number, capacityPerSec: number): string {
  return perSec > capacityPerSec ? STATE.block.strong : INK;
}

export const OUTAGE_FILL = STATE.fail.soft;
export const DONE_COLOR = STATE.probe.strong;

/** 142790 becomes "142,790". */
export const grouped = (value: number): string => value.toLocaleString("en-US");

/** Seconds with two decimals: 2980 becomes "2.98". */
export const seconds = (ms: number): string => (ms / 1000).toFixed(2);
