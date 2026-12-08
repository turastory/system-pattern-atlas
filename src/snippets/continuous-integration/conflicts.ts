/**
 * Counts what a merge left for a person to resolve: the conflict hunks git wrote into a file and
 * the lines inside them. The continuous-integration entry summarized its recorded git histories
 * with these functions (research/verify/continuous-integration/run.mjs).
 *
 * A hunk runs from a `<<<<<<<` line to a `>>>>>>>` line. Lines before `=======` are ours (the
 * branch being merged into), lines after it are theirs. With merge.conflictStyle diff3 or zdiff3
 * the common ancestor's lines sit between `|||||||` and `=======`; they are counted apart.
 */

export interface ConflictCount {
  readonly hunks: number;
  readonly ours: number;
  readonly theirs: number;
  readonly base: number;
}

export function countConflicts(text: string): ConflictCount {
  let hunks = 0;
  let ours = 0;
  let theirs = 0;
  let base = 0;
  let side: "ours" | "base" | "theirs" | null = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("<<<<<<< ")) {
      hunks += 1;
      side = "ours";
    } else if (side !== null && line.startsWith("|||||||")) side = "base";
    else if (side !== null && line === "=======") side = "theirs";
    else if (side !== null && line.startsWith(">>>>>>> ")) side = null;
    else if (side === "ours") ours += 1;
    else if (side === "theirs") theirs += 1;
    else if (side === "base") base += 1;
  }
  return { hunks, ours, theirs, base };
}

/** One merge: the files git could not merge and what each left in conflict. */
export interface MergeConflicts {
  readonly files: Readonly<Record<string, ConflictCount>>;
}

/** Files and lines in conflict over a series of merges; a line counts once per side. */
export function totalConflicts(merges: readonly MergeConflicts[]): {
  readonly conflictedMerges: number;
  readonly files: number;
  readonly hunks: number;
  readonly lines: number;
} {
  const counts = merges.flatMap((merge) => Object.values(merge.files));
  return {
    conflictedMerges: merges.filter((merge) => Object.keys(merge.files).length > 0).length,
    files: counts.length,
    hunks: counts.reduce((total, count) => total + count.hunks, 0),
    lines: counts.reduce((total, count) => total + count.ours + count.theirs, 0),
  };
}
