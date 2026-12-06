import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_RPS instead of the recorded runs so the catalog does not load them; stage.test.ts checks
 * it against recordedRuns.ts (hs/scale-*).
 */

/** Requests per second with 1, 2 and 3 instances on one vCPU each. */
export const THUMB_RPS = [190.1, 381.8, 565.1] as const;

/** Blue for capacity that grows, amber for the shared bottleneck and lost sessions. */
export const GROW_COLOR = STATE.probe.strong;
export const CAP_COLOR = STATE.block.strong;
export const LOST_COLOR = STATE.fail.strong;

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** One decimal: 190.06 becomes "190.1". */
export function oneDecimal(value: number): string {
  return value.toFixed(1);
}
