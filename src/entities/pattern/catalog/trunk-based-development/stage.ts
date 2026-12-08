/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: the five days run left to
 * right, a commit is a dot on its branch's lane, and a merge is a line from the branch down to
 * main, red with a mark when it conflicted.
 */

/** Centre x of `day` (1 to 5) on an axis from `x0` to `x1`. */
export function dayX(day: number, x0: number, x1: number): number {
  return x0 + ((x1 - x0) * (day - 0.5)) / 5;
}

/** The day (1 to 5, or 6 once the play has ended) reached at `share` of the play time. */
export function dayAt(share: number): number {
  return Math.min(6, Math.floor(share * 5) + 1);
}

/** Height of a conflict mark for `lines` lines, `perLine` units each, at least 2. */
export function markHeight(lines: number, perLine: number): number {
  return lines === 0 ? 0 : Math.max(2, lines * perLine);
}
