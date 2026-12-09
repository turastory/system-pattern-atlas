/*
 * Drawing rules shared by the consumer scenes and the card thumbnail: one row per behaviour, the
 * release changing rows one at a time, and a log scale for the population chart.
 */
import { CHANGES, type Change } from "@/entities/pattern/catalog/hyrums-law/recordedRuns";
import { changeAt } from "@/entities/pattern/catalog/hyrums-law/simulation";

/** Whether `change` has landed at `share` (0 to 1) of the release loop. */
export function landed(change: Change, share: number): boolean {
  return share >= changeAt(change);
}

/** How many rows have changed at `share`. */
export function landedCount(share: number): number {
  return CHANGES.filter((change) => landed(change, share)).length;
}

/** x of `users` on a log axis from 1 to 100,000 between `left` and `right`. */
export function logX(users: number, left: number, right: number): number {
  return left + ((right - left) * Math.log10(users)) / 5;
}
