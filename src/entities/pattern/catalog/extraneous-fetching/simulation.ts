/**
 * Extraneous fetching shown with the recorded SQLite runs (recordedRuns.ts): the same answers
 * fetched as whole tables and filtered, projected or summed in the application, against the
 * database returning only the answer. This file holds the scene list, the scene timing, and the
 * one derived measure the story uses: how many bytes come from the database per byte the
 * application sends on (the ratio Azure suggests tracking).
 *
 * Thumbnail scenario (stage.ts GRID):
 * - The top grid fills with the 10,000 product rows SELECT * returns, 100 rows per cell.
 * - When it is full, every cell but one fades: the page shows one category, 100 rows.
 * - The bottom lane fetches just that one cell. The viewer should notice how much was thrown away.
 */

export type SceneId = "filter" | "aggregate" | "fix" | "covering" | "summary";

/** Bytes fetched from the database for each byte the application sends on. */
export function fetchRatio(databaseBytes: number, responseBytes: number): number {
  if (responseBytes <= 0) throw new RangeError(`response bytes ${responseBytes}`);
  return databaseBytes / responseBytes;
}

/** Cells of a grid of `cells` filled after `share` of the fetch, and whether each is kept. */
export function gridState(
  cells: number,
  share: number,
  kept: number,
): { readonly filled: number; readonly kept: number } {
  const filled = Math.floor(Math.max(0, Math.min(1, share)) * cells);
  return { filled, kept: Math.min(kept, filled) };
}

/** Scene loop: the run plays over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_TIMING = {
  fillMs: 3_000,
  dropMs: 900,
  holdMs: 2_100,
  get periodMs() {
    return this.fillMs + this.dropMs + this.holdMs;
  },
  /** Reduced motion: the grid after the fade. */
  get stillAtMs() {
    return this.fillMs + this.dropMs + 100;
  },
};
