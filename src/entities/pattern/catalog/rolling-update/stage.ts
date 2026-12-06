import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_READY instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks it against recordedRuns.ts (ru/s1u0).
 */

/** ru/s1u0: ready v1 and v2 Pods every 500 ms over the first 16 s (maxSurge 1, maxUnavailable 0). */
export const THUMB_READY = {
  v1: [
    4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 0, 0,
  ],
  v2: [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4,
  ],
  bucketMs: 500,
  rolloutMs: 3_000,
} as const;

/** The old version is grey, the new one blue, a failed request red, a timeout amber. */
export const V1 = FAINT;
export const V2 = STATE.probe.strong;
export const FAILED = STATE.fail.strong;
export const TIMED_OUT = STATE.block.strong;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds as seconds with one decimal: 12220.7 becomes "12.2". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}
