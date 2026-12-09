import { INK, STATE, WIRE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. THUMB holds the recorded
 * engine times so the card does not load the recorded runs; stage.test.ts checks them.
 */
export const THUMB = {
  /** Engine time per request formatted in SQL, and with plain rows (ms). */
  inDatabaseMs: 0.2159,
  inApplicationMs: 0.1738,
  /** The lanes' common time span: ten requests formatted in SQL. */
  get windowMs() {
    return this.inDatabaseMs * 10;
  },
};

/** Requests a lane finishes back to back within `elapsedMs`. */
export const servedBy = (elapsedMs: number, perRequestMs: number): number =>
  Math.floor(elapsedMs / perRequestMs + 1e-9);

/** Amber for the work the database did that the application could do, ink for data access. */
export const EXTRA_COLOR = STATE.block.strong;
export const DATA_COLOR = INK;
export const EMPTY_COLOR = WIRE;

/** 2617844 becomes "2,617,844". */
export const grouped = (value: number): string => value.toLocaleString("en-US");

/** A time for labels: 26.2216 stays, 1309.5275 becomes "1,309.5", 7.8803 becomes "7.88". */
export function msText(value: number): string {
  if (value >= 1_000) return grouped(Math.round(value * 10) / 10);
  if (value >= 1) return value.toFixed(2);
  return value.toFixed(4);
}

/** Requests per second for labels: 6337.1 becomes "6,337". */
export const rateText = (value: number): string => grouped(Math.round(value));
