import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_DEPTHS instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks these numbers against recordedRuns.ts.
 */

/** Rows read for the page after each depth: [OFFSET, keyset]. */
export const THUMB_DEPTHS = [
  [20, 20],
  [1_020, 20],
  [10_020, 20],
  [100_020, 20],
  [500_020, 20],
  [1_000_000, 20],
] as const satisfies readonly (readonly [number, number])[];

/** Bar length for `value` on a log10 axis `width` long from 1 to `max`, at least `min`. */
export function logBar(value: number, max: number, width: number, min = 1.5): number {
  if (value <= 1) return min;
  return Math.max(min, (Math.log10(Math.min(value, max)) / Math.log10(max)) * width);
}

/** Amber for OFFSET (rows read and thrown away, or rows lost), blue for keyset. */
export function pageColor(isOffset: boolean): string {
  return isOffset ? STATE.block.strong : STATE.probe.strong;
}

/** Whole numbers with thousands separators: 500020 becomes "500,020". */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds: three decimals below 0.1 ms, two below 1 ms, one below 10, whole otherwise. */
export function msLabel(ms: number): string {
  if (ms < 0.1) return ms.toFixed(3);
  if (ms < 1) return ms.toFixed(2);
  if (ms < 10) return ms.toFixed(1);
  return String(Math.round(ms));
}
