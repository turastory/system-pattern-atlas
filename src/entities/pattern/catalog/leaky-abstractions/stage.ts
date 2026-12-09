import { INK, STATE, WIRE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. GRID holds the largest
 * matrix's recorded times so the card does not load the recorded runs; stage.test.ts checks it.
 */
export const GRID = { cells: 6, rowsUs: 6864.8, columnsUs: 74995.5 } as const;

/** Ink for the fast path, amber for the slow one, red for a lost packet. */
export const FAST_COLOR = INK;
export const SLOW_COLOR = STATE.block.strong;
export const LOST_COLOR = STATE.fail.strong;
export const EMPTY_COLOR = WIRE;

/** Cells of an n by n grid filled after `share` of the work, in row or column order. */
export function filledCells(n: number, share: number, order: "rows" | "columns"): boolean[][] {
  const filled = Math.floor(Math.max(0, Math.min(1, share)) * n * n);
  return Array.from({ length: n }, (_, row) =>
    Array.from(
      { length: n },
      (_, col) => (order === "rows" ? row * n + col : col * n + row) < filled,
    ),
  );
}

export const oneDecimal = (value: number): string => value.toFixed(1);
/** 74995.5 becomes "74,995.5". */
export const grouped = (value: number, digits = 1): string =>
  value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
