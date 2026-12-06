import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB_*
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks them
 * against recordedRuns.ts (sm/lock-timeout).
 */

/** sm/lock-timeout: the long transaction and each ALTER attempt, ms rounded. */
export const THUMB_LONG_TX = { beginMs: 501, commitMs: 3_500 } as const;
export const THUMB_ATTEMPTS = [
  { startMs: 1_008, endMs: 1_214, isOk: false },
  { startMs: 1_715, endMs: 1_917, isOk: false },
  { startMs: 2_417, endMs: 2_618, isOk: false },
  { startMs: 3_119, endMs: 3_321, isOk: false },
  { startMs: 3_821, endMs: 3_823, isOk: true },
] as const;

/** Blue for applied work, amber for waiting, red for a failure. */
export const APPLIED = STATE.probe.strong;
export const WAITING = STATE.block.strong;
export const FAILED = STATE.fail.strong;

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/**
 * Bar height for a latency on a log scale: 1 ms is 0, `topMs` is the full `height`. Request
 * latencies here run from about 1 ms to 2.5 s.
 */
export function latencyHeight(ms: number, height: number, topMs = 3_000): number {
  if (ms <= 1) return 0;
  return Math.min(1, Math.log10(ms) / Math.log10(topMs)) * height;
}
