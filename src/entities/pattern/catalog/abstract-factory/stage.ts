/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: jobs and files light up one
 * at a time after a short pause.
 */
import type { FileDiff } from "@/entities/pattern/catalog/abstract-factory/recordedRuns";
import { isFactoryFile } from "@/entities/pattern/catalog/abstract-factory/recordedRuns";
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before anything lights up. */
export const START_AT = 0.15;
/** Share of the loop by which everything has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many items have lit up at `share` (0 to 1) of the loop. */
export function litCount(items: number, share: number): number {
  if (share < START_AT) return 0;
  return Math.min(items, Math.floor(((share - START_AT) / (ALL_LIT_AT - START_AT)) * items) + 1);
}

/** A job dot: green once done, red once failed. */
export function jobTone(failed: boolean, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  return failed ? "fail" : "probe";
}

/** A file square: a concrete factory edited is red, another edit amber, a new file green. */
export function fileTone(diff: FileDiff, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  if (diff.created) return "probe";
  return isFactoryFile(diff) ? "fail" : "block";
}
