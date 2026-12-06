import { FAINT, MUTED, STATE } from "@/shared/sim/palette";
import type { StageName } from "@/snippets/continuous-delivery/delivery";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_RUNS instead of the recorded runs so the catalog does not load them; stage.test.ts checks
 * it against recordedRuns.ts (cd/batch1).
 */

/** cd/batch1 in order: each run's label and the stage it failed at (null: deployed). */
export const THUMB_RUNS: readonly { readonly label: string; readonly failAt: StageName | null }[] =
  [
    { label: "c1", failAt: null },
    { label: "c2", failAt: null },
    { label: "c3", failAt: null },
    { label: "c4", failAt: null },
    { label: "c5", failAt: null },
    { label: "c6", failAt: null },
    { label: "c7", failAt: "integration" },
    { label: "revert-c7", failAt: null },
    { label: "c8", failAt: null },
    { label: "c9", failAt: null },
    { label: "c10", failAt: null },
  ];

/** A passed stage or a deployed change is blue, a failure red, waiting or rework amber. */
export const PASSED = STATE.probe.strong;
export const FAILED = STATE.fail.strong;
export const WAITING = STATE.block.strong;
export const IDLE = FAINT;
export const TEXT = MUTED;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Milliseconds as seconds with one decimal: 10244 becomes "10.2". */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

/** The first eight hex digits of a sha256, as the scenes print a digest. */
export function shortDigest(hex: string): string {
  return hex.slice(0, 8);
}
