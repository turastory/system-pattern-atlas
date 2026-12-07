import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts (hpa/overload).
 */

/** hpa/overload per 5 s: requests sent, Ready Pods and Pods not terminating (Ready or starting). */
export const THUMB = {
  sent: [
    30, 30, 30, 30, 30, 30, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200,
    200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    30, 30, 30, 30, 30, 30, 30,
  ],
  ready: [
    1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7,
    7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 5, 5, 5, 2, 2,
  ],
  pods: [
    1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7,
    7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 5, 5, 5, 2, 2,
  ],
  bucketMs: 5_000,
} as const;

/** Requests grey, Ready Pods blue, failures red, slow answers amber. */
export const LOAD = FAINT;
export const READY = STATE.probe.strong;
export const FAILED = STATE.fail.strong;
export const SLOW = STATE.block.strong;

/** The HPA's maxReplicas in hpa.yaml: the Pod band has room for this many. */
export const MAX_PODS = 8;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Bar height for a latency on a log scale from 10 ms (0) to 10 s (full). */
export function latencyHeight(ms: number, full: number): number {
  if (!(ms > 10)) return 0;
  return Math.min(1, Math.log10(ms / 10) / 3) * full;
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds as seconds with no decimals: 61234 becomes "61". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(0);
}
