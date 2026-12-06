import { STATE } from "@/shared/sim/palette";
import { addDatabase, roundRobin } from "@/snippets/sharding/router";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_BEFORE and THUMB_AFTER instead of the recorded runs so the catalog does not load them;
 * stage.test.ts checks them against recordedRuns.ts (sh/reshard-ring).
 */

/** Rows per shard before and after a fifth shard joined a hash ring of 100 points per shard. */
export const THUMB_BEFORE = [49_279, 51_871, 48_447, 50_403] as const;
export const THUMB_AFTER = [42_427, 37_502, 40_813, 39_118, 40_140] as const;

/** 64 logical shards placed round robin on four databases, then after addDatabase. */
export const LOGICAL_BEFORE = roundRobin(64, 4);
export const LOGICAL_AFTER = addDatabase(LOGICAL_BEFORE);

/** Amber for skew and rows that moved, blue for the new shard and even spread. */
export const HOT_COLOR = STATE.block.strong;
export const NEW_COLOR = STATE.probe.strong;

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Percent with one decimal: 0.7999 becomes "80.0%". */
export function percent(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

/** Milliseconds: three decimals below 1 ms, one below 100, whole otherwise. */
export function msLabel(ms: number): string {
  if (ms < 1) return ms.toFixed(3);
  if (ms < 100) return ms.toFixed(1);
  return String(Math.round(ms));
}
