import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_QUERIES instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks these numbers against recordedRuns.ts.
 */

/** [start, to] of the queries of rtt-lazy-100 and rtt-join-100 that start in the first 60 ms. */
export const THUMB_QUERIES = {
  lazy: [
    [0.1, 4.34],
    [5.2, 10.71],
    [10.8, 15.57],
    [15.6, 19.75],
    [19.8, 23.96],
    [24, 28.28],
    [28.3, 32.55],
    [32.6, 36.24],
    [36.2, 39.79],
    [39.8, 43.98],
    [44, 48.21],
    [48.2, 51.97],
    [52, 55.52],
    [55.5, 59.6],
    [59.6, 63.89],
  ],
  join: [[0, 4.4]],
} as const satisfies Record<"lazy" | "join", readonly (readonly [number, number])[]>;

export const THUMB_END_MS = 60;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Bar length for `value` on an axis `width` wide that ends at `max`, at least `min`. */
export function barWidth(value: number, max: number, width: number, min = 1.5): number {
  return Math.max(min, (Math.min(value, max) / max) * width);
}

/** Query colour: amber for a query per item, blue for a query that loads the whole page. */
export function queryColor(isPerItem: boolean): string {
  return isPerItem ? STATE.block.strong : STATE.probe.strong;
}

/** Duration text: seconds from 1 s up, ms with one decimal below 10, whole ms otherwise. */
export function durationLabel(ms: number): { readonly value: string; readonly unit: "s" | "ms" } {
  if (ms >= 1000) return { value: (ms / 1000).toFixed(1), unit: "s" };
  if (ms < 10) return { value: ms.toFixed(1), unit: "ms" };
  return { value: String(Math.round(ms)), unit: "ms" };
}

/** Byte count as KB or MB with up to two decimals (1 KB = 1000 bytes). */
export function bytesLabel(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  return `${Math.round(bytes / 1000)} KB`;
}
