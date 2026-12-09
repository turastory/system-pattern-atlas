import { INK, STATE, WIRE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. GRID holds the recorded row
 * counts so the card does not load the recorded runs; stage.test.ts checks them.
 */
export const GRID = {
  /** Rows SELECT * returned and rows the page kept (one category). */
  fetchedRows: 10_000,
  keptRows: 100,
  rowsPerCell: 100,
} as const;

/** Amber for fetched-then-discarded data, ink for the data the answer uses. */
export const EXTRA_COLOR = STATE.block.strong;
export const USED_COLOR = INK;
export const EMPTY_COLOR = WIRE;

/** 10458894 becomes "10,458,894". */
export const grouped = (value: number): string => value.toLocaleString("en-US");

/** A ratio for labels: 5258.4 becomes "5,258", 13.33 becomes "13.3", 2.277 becomes "2.28". */
export function ratioText(value: number): string {
  if (value >= 100) return grouped(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

/** "SEARCH products USING COVERING INDEX products_category_name (category=?)" without the index. */
export const shortPlan = (plan: string): string =>
  plan.replace(/ products_category_name \(category=\?\)$/, "");
