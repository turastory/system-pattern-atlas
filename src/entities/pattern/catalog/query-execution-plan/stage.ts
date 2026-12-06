import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_ROWS instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks these numbers against recordedRuns.ts.
 */

/** The qp/stale-before Nested Loop: rows the planner expected and rows that came back. */
export const THUMB_ROWS = { estimated: 1, actual: 100_000 } as const;

/** Bar length for `value` on a log10 axis `width` wide from 1 to `max`, at least `min`. */
export function logBar(value: number, max: number, width: number, min = 1.5): number {
  if (value <= 1) return min;
  return Math.max(min, (Math.log10(Math.min(value, max)) / Math.log10(max)) * width);
}

/** Bar colour: amber where the plan went wrong or read too much, blue where it read little. */
export function planColor(isWasteful: boolean): string {
  return isWasteful ? STATE.block.strong : STATE.probe.strong;
}

/** Whole numbers with thousands separators: 100000 becomes "100,000". */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds: two decimals below 1 ms, one below 10 ms, whole ms otherwise. */
export function msLabel(ms: number): string {
  if (ms < 1) return ms.toFixed(2);
  if (ms < 10) return ms.toFixed(1);
  return String(Math.round(ms));
}
