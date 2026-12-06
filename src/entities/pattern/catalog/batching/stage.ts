import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * LOAD_MS instead of the recorded runs so the catalog does not load them; stage.test.ts checks
 * these numbers against recordedRuns.ts.
 */

/** elapsed_ms of the four direct load runs, in LOADS order. */
export const LOAD_MS = {
  rowAutocommit: 4821.1,
  rowTx: 2881.1,
  multi: 120.6,
  copy: 19.3,
} as const;

/** Bar length for `ms` on an axis `width` wide that ends at `maxMs`, at least `min`. */
export function barWidth(ms: number, maxMs: number, width: number, min = 1.5): number {
  return Math.max(min, (Math.min(ms, maxMs) / maxMs) * width);
}

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Bar colour: amber while one statement carries one row, blue once rows are batched. */
export function loadColor(isBatched: boolean): string {
  return isBatched ? STATE.probe.strong : STATE.block.strong;
}

/** Duration text: seconds with one decimal from 1 s up, whole ms below. */
export function durationLabel(ms: number): { readonly value: string; readonly unit: "s" | "ms" } {
  return ms >= 1000
    ? { value: (ms / 1000).toFixed(1), unit: "s" }
    : { value: String(Math.round(ms)), unit: "ms" };
}
