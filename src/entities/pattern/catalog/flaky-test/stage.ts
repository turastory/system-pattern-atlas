/*
 * Drawing rules shared by the chapter scenes and the card thumbnail. A row of runs is a 40 x 5
 * grid of cells that fill one run at a time. The recorded runs give how many runs failed, not
 * which ones, so the failed cells are spread evenly over the row.
 */

export const GRID_COLS = 40;
export const GRID_ROWS = 5;

/** Share of the loop before the first run lights up. */
export const START_AT = 0.08;
/** Share of the loop by which every run has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many of `cells` have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < START_AT) return 0;
  return Math.min(cells, Math.floor(((share - START_AT) / (ALL_LIT_AT - START_AT)) * cells) + 1);
}

/** Indices of `failed` cells spread evenly over `runs` cells. */
export function spread(failed: number, runs: number): ReadonlySet<number> {
  const marks = new Set<number>();
  for (let i = 0; i < failed; i += 1) marks.add(Math.floor(((i + 0.5) * runs) / failed));
  return marks;
}

/** Top-left corner of run `index` in a grid at (x, y) with cells of `size` and `gap`. */
export function cellAt(
  index: number,
  x: number,
  y: number,
  size: number,
  gap: number,
): { readonly x: number; readonly y: number } {
  const col = index % GRID_COLS;
  const row = Math.floor(index / GRID_COLS);
  return { x: x + col * (size + gap), y: y + row * (size + gap) };
}

/** Percent with one decimal, as the scenes print it. */
export const percent = (part: number, whole: number) =>
  `${Math.round((part / whole) * 1000) / 10}%`;
