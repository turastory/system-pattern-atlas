import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_SWITCH instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks it against recordedRuns.ts (bg/switch).
 */

/** The bg/switch run: SIGHUP at 4,001 ms of 10 s, no failed request. */
export const THUMB_SWITCH = { switchMs: 4_001, endMs: 10_000, errors: 0 } as const;

/** The two environments are named after colours, so the stage uses them; red is failure. */
export const BLUE = STATE.probe.strong;
export const GREEN = "#30a46c";
export const FAILED = STATE.fail.strong;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds as seconds with one decimal: 3890.6 becomes "3.9". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}
