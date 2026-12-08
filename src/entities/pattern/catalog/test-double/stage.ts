/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: after the run starts, test
 * cells light up one at a time, ink when the test passed (healthy, no state colour) and red when
 * it failed.
 */
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before the run starts; cells light up after it. */
export const RUN_AT = 0.15;
/** Share of the loop by which every cell has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many of `cells` have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < RUN_AT) return 0;
  return Math.min(cells, Math.floor(((share - RUN_AT) / (ALL_LIT_AT - RUN_AT)) * cells) + 1);
}

export function cellTone(failed: boolean, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  return failed ? "fail" : "on";
}
