import { RECIPE_KEYS } from "@/snippets/snowflake-server/fleet";
import { GRID, STATE } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Cell colour for key `k` of a server whose drift mask is `mask`. */
export function cellColor(mask: number, k: number): string {
  if ((mask & (1 << k)) === 0) return GRID;
  return k < RECIPE_KEYS ? STATE.block.strong : STATE.fail.strong;
}

/** y of key row `k` in a column whose first row starts at `top`; a gap splits recipe and image keys. */
export function rowY(k: number, top: number, cellH: number, gap: number, splitGap: number): number {
  return top + k * (cellH + gap) + (k >= RECIPE_KEYS ? splitGap : 0);
}

/** x of server column `s` from `x0`. */
export const colX = (s: number, x0: number, colW: number, colGap: number): number =>
  x0 + s * (colW + colGap);

export const REBUILT_COLOR = STATE.probe.strong;
export const DRIFT_COLOR = STATE.block.strong;
export const OUTSIDE_COLOR = STATE.fail.strong;
