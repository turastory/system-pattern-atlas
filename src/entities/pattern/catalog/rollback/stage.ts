import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_FAILED instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks it against recordedRuns.ts (rb/undo-kept, rb/switch, rb/flag).
 */

/** Failed requests every 500 ms over the first 15 s; each run is rolled back at 3 s. */
export const THUMB_FAILED = {
  undo: [
    32, 30, 30, 28, 32, 27, 31, 31, 32, 21, 23, 24, 21, 17, 18, 14, 16, 11, 7, 9, 6, 0, 0, 0, 0, 0,
    0, 0, 0, 0,
  ],
  switch: [
    32, 32, 26, 31, 33, 27, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  flag: [
    29, 33, 30, 28, 32, 30, 29, 28, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0,
  ],
  bucketMs: 500,
  decisionMs: 3_000,
} as const;

/** The older version is grey, the newer one blue, a failed request red. */
export const OLDER = FAINT;
export const NEWER = STATE.probe.strong;
export const FAILED = STATE.fail.strong;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds as seconds with one decimal: 7485.0 becomes "7.5". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}
