/**
 * Measures a branch at the moment it merges into trunk: how old it is, how far it and trunk
 * moved apart since they split, and whether it stayed short-lived. The trunk-based-development
 * entry summarized its recorded git histories with these functions
 * (research/verify/trunk-based-development/run.mjs).
 *
 * trunkbaseddevelopment.com: a short-lived feature branch "should only last a couple of days";
 * any longer than two days risks it becoming a long-lived feature branch. MAX_AGE_HOURS reads
 * those two days as 48 hours, the same value as BRANCH_MAX_AGE_HOURS in branch-age.yml.
 */

export const MAX_AGE_HOURS = 48;

/** One line of `git diff --numstat`: lines added and removed in a file. */
export interface FileChange {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

/** Parses `git diff --numstat`; binary files ("-") count as 0 lines. */
export function parseNumstat(text: string): FileChange[] {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [added = "0", removed = "0", file = ""] = line.split("\t");
      return { file, added: Number(added) || 0, removed: Number(removed) || 0 };
    });
}

/** Lines changed (added plus removed) over a diff. */
export function changedLines(changes: readonly FileChange[]): number {
  return changes.reduce((sum, change) => sum + change.added + change.removed, 0);
}

/**
 * How far a branch and trunk moved apart: the lines each changed since their merge base, and
 * the files both sides touched, where a conflict can only happen.
 */
export interface Divergence {
  readonly branchLines: number;
  readonly trunkLines: number;
  readonly sharedFiles: readonly string[];
}

export function divergence(
  branch: readonly FileChange[],
  trunk: readonly FileChange[],
): Divergence {
  const trunkFiles = new Set(trunk.map((change) => change.file));
  return {
    branchLines: changedLines(branch),
    trunkLines: changedLines(trunk),
    sharedFiles: branch.map((change) => change.file).filter((file) => trunkFiles.has(file)),
  };
}

/** Hours from the branch's first commit to `nowSec` (both Unix seconds). */
export function ageHours(firstCommitSec: number, nowSec: number): number {
  return Math.max(0, nowSec - firstCommitSec) / 3600;
}

export function isShortLived(hours: number, maxHours = MAX_AGE_HOURS): boolean {
  return hours <= maxHours;
}

/** One branch merged into trunk. */
export interface BranchMerge {
  readonly branch: string;
  readonly ageHours: number;
  readonly divergence: Divergence;
  /** Lines left inside conflict markers, both sides counted; 0 for a clean merge. */
  readonly conflictLines: number;
}

export interface MergeSummary {
  readonly merges: number;
  readonly maxAgeHours: number;
  readonly longLived: readonly string[];
  readonly maxDivergedLines: number;
  readonly conflictedMerges: number;
  readonly conflictLines: number;
}

/**
 * The merges of one history: the oldest branch, the branches past the limit, the most lines the
 * two sides had moved apart at a merge, and the conflicts.
 */
export function summarize(merges: readonly BranchMerge[], maxHours = MAX_AGE_HOURS): MergeSummary {
  return {
    merges: merges.length,
    maxAgeHours: Math.max(0, ...merges.map((merge) => merge.ageHours)),
    longLived: merges
      .filter((merge) => !isShortLived(merge.ageHours, maxHours))
      .map((merge) => merge.branch),
    maxDivergedLines: Math.max(
      0,
      ...merges.map((merge) => merge.divergence.branchLines + merge.divergence.trunkLines),
    ),
    conflictedMerges: merges.filter((merge) => merge.conflictLines > 0).length,
    conflictLines: merges.reduce((sum, merge) => sum + merge.conflictLines, 0),
  };
}
