import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_RUN instead of the recorded runs so the catalog does not load them; stage.test.ts checks
 * it against recordedRuns.ts (cr/detect-5-r1).
 */

/** cr/detect-5-r1: canary answers and failures per second, and the rollback moment. */
export const THUMB_RUN = {
  perSecond: [20, 22, 20, 18, 1, 0, 0],
  errorsPerSecond: [1, 2, 1, 0, 0, 0, 0],
  rollbackMs: 4_001,
} as const;

/** Stable traffic is grey, the canary blue, a failed canary answer red. */
export const STABLE = FAINT;
export const CANARY = STATE.probe.strong;
export const FAILED = STATE.fail.strong;
/** Users who saw both versions. */
export const MIXED = STATE.block.strong;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds as seconds with one decimal: 14001.0 becomes "14.0". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}
