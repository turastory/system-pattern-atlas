import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts (gs/prestop).
 */

/** gs/prestop over the first 9 s: the deleted Pod's requests in progress every 500 ms, and its moments. */
export const THUMB = {
  inFlight: [17, 10, 19, 16, 19, 15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bucketMs: 500,
  /** From the start of the load. */
  deleteMs: 3_001.2,
  /** From the delete. */
  sigtermMs: 5_083.8,
  stoppedMs: 5_186.7,
} as const;

/** Answers from the other Pods are grey, from the deleted Pod blue; failures red, timeouts amber. */
export const OTHERS = FAINT;
export const VICTIM = STATE.probe.strong;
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

/** Milliseconds as seconds with one decimal: 5126.6 becomes "5.1". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}
