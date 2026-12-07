import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts (pdb/max1).
 */

/** pdb/max1 over the first 20 s: Pods per 500 ms by state and node, and the drain's 429s. */
export const THUMB = {
  readyAgent: [
    3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  readyServer: [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3,
    3, 3, 3, 3, 3, 3, 3, 3,
  ],
  /** New Pods on the server node that are not Ready yet. */
  unready: [
    0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  /** Evicted Pods on the drained node, in preStop or draining. */
  terminating: [
    0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 0, 0,
  ],
  bucketMs: 500,
  /** The drain, from the start of the load. */
  drainMs: 3_000.6,
  /** Each 429, from the drain. */
  refused: [91.1, 93.6, 5_671.1],
} as const;

/** Pods on the drained node are grey, on the other node blue; failures red, timeouts amber. */
export const AGENT = FAINT;
export const SERVER = STATE.probe.strong;
export const OK = FAINT;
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

/** Milliseconds as seconds with one decimal: 16825.2 becomes "16.8". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}
