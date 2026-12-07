/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: after the change lands,
 * cells light up one at a time, red when the change touched them and blue (probe) when not.
 */
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before the change lands; cells light up after it. */
export const CHANGE_AT = 0.15;
/** Share of the loop by which every cell has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many of `cells` have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < CHANGE_AT) return 0;
  return Math.min(cells, Math.floor(((share - CHANGE_AT) / (ALL_LIT_AT - CHANGE_AT)) * cells) + 1);
}

export function cellTone(touched: boolean, lit: boolean): Tone | undefined {
  if (!lit) return undefined;
  return touched ? "fail" : "probe";
}

/** Vertical centre of row `index` of `count` rows spread between `top` and `bottom`. */
export function rowY(index: number, count: number, top: number, bottom: number): number {
  return top + ((bottom - top) * (index + 0.5)) / count;
}

/**
 * The undo scene's history at `share` of the loop: commands are executed one by one until
 * `split`, then undone one by one. Returns how many are executed and how many undone so far.
 */
export function historyAt(
  commands: number,
  share: number,
  split = 0.45,
): { readonly executed: number; readonly undone: number } {
  const forward = Math.min(commands, Math.floor((share / split) * commands) + (share > 0 ? 1 : 0));
  if (share < split) return { executed: Math.min(commands, forward), undone: 0 };
  const back = Math.min(commands, Math.floor(((share - split) / (0.9 - split)) * commands) + 1);
  return { executed: commands, undone: back };
}
