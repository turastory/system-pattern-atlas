import { STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_ROWS instead of the recorded runs so the catalog does not load them; stage.test.ts checks
 * it against recordedRuns.ts (tp/load).
 */

/** Rows per monthly partition of 2026, January to December. */
export const THUMB_ROWS = [
  254_795, 230_137, 254_795, 246_575, 254_794, 246_576, 254_794, 254_795, 246_575, 254_795, 246_575,
  254_794,
] as const;

/** Index of March, the month the queries read. */
export const MARCH = 2;

/** Blue for partitions a query reads, amber for dead rows and work that piles up. */
export const READ_COLOR = STATE.probe.strong;
export const DEAD_COLOR = STATE.block.strong;

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Bytes as megabytes with one decimal: 41956304 becomes "42.0". */
export function mb(bytes: number): string {
  return (bytes / 1_000_000).toFixed(1);
}

/** Milliseconds: two decimals below 100, whole otherwise. */
export function msLabel(ms: number): string {
  return ms < 100 ? ms.toFixed(2) : String(Math.round(ms));
}
