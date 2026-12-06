import type { EvictionRun } from "@/entities/pattern/catalog/cache-eviction/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Hit ratios drawn between these two values, so differences of a few points show. */
export const RATIO_FLOOR = 0.4;
export const RATIO_CEIL = 0.9;

/** Height of a bar for `ratio` on a chart `h` tall, clamped to the drawn range. */
export function barHeight(ratio: number, h: number): number {
  const share = (ratio - RATIO_FLOOR) / (RATIO_CEIL - RATIO_FLOOR);
  return Math.max(1, Math.min(1, Math.max(0, share)) * h);
}

/**
 * x of bar `index` on a chart from `x0` to `x1`. A scan run leaves one empty slot before its
 * first window after the scan, where the scan is drawn.
 */
export function barX(run: EvictionRun, index: number, x0: number, x1: number): number {
  const slots = run.windows.length + (run.scanBefore === undefined ? 0 : 1);
  const slot = run.scanBefore !== undefined && index >= run.scanBefore ? index + 1 : index;
  return x0 + (slot * (x1 - x0)) / slots;
}

/** Width of one bar slot. */
export function slotWidth(run: EvictionRun, x0: number, x1: number): number {
  return (x1 - x0) / (run.windows.length + (run.scanBefore === undefined ? 0 : 1));
}

/** Whether bar `index` is the first one after the scan, drawn in the failure colour if it dropped. */
export function isAfterScan(run: EvictionRun, index: number): boolean {
  return run.scanBefore === index;
}
