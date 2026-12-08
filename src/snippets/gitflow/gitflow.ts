/**
 * The git commands of Vincent Driessen's branching model (git-flow), as his 2010 post lists them,
 * and of releasing the same work from trunk, so the two can be run and counted side by side. The
 * gitflow entry ran these plans in a temporary repository
 * (research/verify/gitflow/run.mjs). `main` stands for the post's `master`; the post names
 * release-* and hotfix-* branches and lets features take any other name (feature/ is this file's).
 *
 * git-flow: features branch off develop and merge back with --no-ff; a release branch leaves
 * develop, merges into main, is tagged there and merges back into develop; a hotfix branch leaves
 * main and merges into main and develop, or into the release branch when one exists.
 */

export type CommandKind =
  | "branch" // create a branch: git checkout -b
  | "switch" // git checkout <branch>
  | "merge" // git merge --no-ff
  | "tag" // git tag -a
  | "delete" // git branch -d
  | "cherry-pick" // git cherry-pick -x
  | "bump"; // commit the version number

export interface Command {
  readonly kind: CommandKind;
  readonly args: readonly string[];
}

const c = (kind: CommandKind, ...args: string[]): Command => ({ kind, args });
const bump = (version: string): Command =>
  c("bump", "commit", "-a", "-m", `Bumped version number to ${version}`);

export const gitflow = {
  featureStart: (name: string) => [c("branch", "checkout", "-b", `feature/${name}`, "develop")],
  featureFinish: (name: string) => [
    c("switch", "checkout", "develop"),
    c("merge", "merge", "--no-ff", `feature/${name}`),
    c("delete", "branch", "-d", `feature/${name}`),
  ],
  /** Branch off develop, then bump the version (the post's bump-version.sh) and commit. */
  releaseStart: (version: string) => [
    c("branch", "checkout", "-b", `release-${version}`, "develop"),
    bump(version),
  ],
  releaseFinish: (version: string) => [
    c("switch", "checkout", "main"),
    c("merge", "merge", "--no-ff", `release-${version}`),
    c("tag", "tag", "-a", version, "-m", version),
    c("switch", "checkout", "develop"),
    c("merge", "merge", "--no-ff", `release-${version}`),
    c("delete", "branch", "-d", `release-${version}`),
  ],
  hotfixStart: (version: string) => [
    c("branch", "checkout", "-b", `hotfix-${version}`, "main"),
    bump(version),
  ],
  /**
   * Merge into main and tag, then into `mergeBackInto`: develop, or the open release branch. With
   * null the second merge is skipped: the mistake the post's rule guards against.
   */
  hotfixFinish: (version: string, mergeBackInto: string | null = "develop") => [
    c("switch", "checkout", "main"),
    c("merge", "merge", "--no-ff", `hotfix-${version}`),
    c("tag", "tag", "-a", version, "-m", version),
    ...(mergeBackInto
      ? [
          c("switch", "checkout", mergeBackInto),
          c("merge", "merge", "--no-ff", `hotfix-${version}`),
        ]
      : []),
    c("delete", "branch", "-d", `hotfix-${version}`),
  ],
};

export const trunk = {
  /** A short-lived branch off main for one change. */
  start: (name: string) => [c("branch", "checkout", "-b", name, "main")],
  finish: (name: string) => [
    c("switch", "checkout", "main"),
    c("merge", "merge", "--no-ff", name),
    c("delete", "branch", "-d", name),
  ],
  /** Release from trunk: tag main. */
  release: (version: string) => [c("tag", "tag", "-a", version, "-m", version, "main")],
  /**
   * A fix already merged to main goes to a released version: a release branch made from the
   * release tag when it is first needed, a cherry-pick of the fix, a tag.
   */
  patch: (fromTag: string, version: string, fixCommit: string) => [
    c("branch", "checkout", "-b", `release-${fromTag}`, fromTag),
    c("cherry-pick", "cherry-pick", "-x", fixCommit),
    c("tag", "tag", "-a", version, "-m", version),
    c("switch", "checkout", "main"),
  ],
};

export type CommandCounts = Readonly<Record<CommandKind | "total", number>>;

/** How many commands of each kind a plan ran. */
export function countCommands(commands: readonly Command[]): CommandCounts {
  const counts: Record<CommandKind | "total", number> = {
    branch: 0,
    switch: 0,
    merge: 0,
    tag: 0,
    delete: 0,
    "cherry-pick": 0,
    bump: 0,
    total: 0,
  };
  for (const command of commands) {
    counts[command.kind] += 1;
    counts.total += 1;
  }
  return counts;
}
