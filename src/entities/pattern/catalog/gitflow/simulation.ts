/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: the same work
 * (a route, a coupon feature, an express shipping change, a fix for a free shipping bug) released
 * as 1.0.0, 1.0.1 and 1.1.0 with git-flow, with git-flow where the hotfix was never merged into
 * develop, and from trunk. The graphs follow the order research/verify/gitflow/run.mjs ran the
 * plans of the snippet's gitflow.ts; conflicts, tags and prices come from the recorded rows.
 *
 * Thumbnail scenario (THUMBNAIL): the git-flow graph grows step by step: develop leaves main,
 * features join develop, a release joins main with a tag, then a hotfix leaves main and merges
 * back into main and develop. The viewer should notice the hotfix going into two branches.
 */
import { RESULTS } from "@/entities/pattern/catalog/gitflow/recordedRuns";
import { countCommands, gitflow } from "@/snippets/gitflow/gitflow";

export type Run = "gitflow" | "gitflow-forgot" | "trunk";
export type SceneId = "model" | "release" | "hotfix" | "forgot" | "trunk";
export type Lane = "main" | "hotfix" | "release" | "develop" | "feature" | "short";

interface RecordedMerge {
  readonly command: string;
  readonly into: string;
  readonly conflicts: Readonly<Record<string, { readonly ours: number; readonly theirs: number }>>;
  readonly resolved: string | null;
}
export interface TagState {
  readonly version: string;
  readonly fixTest: boolean;
  readonly line: string;
  readonly probe: { readonly total: number; readonly shipping: number };
  readonly test: {
    readonly ok: boolean;
    readonly tests: number;
    readonly failed: readonly string[];
  };
}
interface RunResult {
  readonly commands: ReturnType<typeof countCommands>;
  readonly merges: readonly RecordedMerge[];
  readonly tags: Readonly<Record<"1.0.0" | "1.0.1" | "1.1.0", TagState>>;
  readonly branchesLeft: readonly string[];
  readonly releaseBranch?: TagState & {
    readonly guard: { readonly pass: boolean; readonly output: string };
  };
  readonly developGuard?: { readonly pass: boolean; readonly output: string };
}

const rows = RESULTS as unknown as Readonly<Record<string, RunResult>>;
export const result = (run: Run): RunResult => rows[`${run}_result`]!;

/** The conflicted merges or cherry-picks of a run, with the lines on each side. */
export function conflictsOf(run: Run) {
  return result(run)
    .merges.filter((m) => Object.keys(m.conflicts).length > 0)
    .map((m) => ({
      ...m,
      files: Object.keys(m.conflicts),
      lines: Object.values(m.conflicts).reduce((n, c) => n + c.ours + c.theirs, 0),
    }));
}

/** git commands to start and finish one release (gitflow.ts). */
export const RELEASE_COMMANDS = countCommands([
  ...gitflow.releaseStart("1.1.0"),
  ...gitflow.releaseFinish("1.1.0"),
]).total;

/** One step of a drawn history: a commit on a lane, or a merge from one lane into another. */
export interface GraphStep {
  readonly lane: Lane;
  readonly kind: "commit" | "merge";
  /** For a commit: the lane it branched from; for a merge: the lane merged from. */
  readonly from?: Lane;
  readonly tag?: "1.0.0" | "1.0.1" | "1.1.0";
  readonly label?: string;
  readonly conflict?: boolean;
}

const forgot = (run: Run) => run === "gitflow-forgot";
const conflicted = (run: Run, branch: string, into: string) =>
  conflictsOf(run).some((m) => m.command.endsWith(` ${branch}`) && m.into === into);

/** The git-flow history in the order the run made it. */
export function gitflowGraph(run: "gitflow" | "gitflow-forgot"): readonly GraphStep[] {
  return [
    { lane: "main", kind: "commit", label: "0.9.0" },
    { lane: "develop", kind: "commit", from: "main" },
    { lane: "feature", kind: "commit", from: "develop", label: "orders" },
    { lane: "develop", kind: "merge", from: "feature" },
    { lane: "release", kind: "commit", from: "develop", label: "1.0.0" },
    { lane: "main", kind: "merge", from: "release", tag: "1.0.0" },
    { lane: "develop", kind: "merge", from: "release" },
    { lane: "feature", kind: "commit", from: "develop", label: "coupon" },
    { lane: "develop", kind: "merge", from: "feature" },
    { lane: "feature", kind: "commit", from: "develop", label: "express" },
    { lane: "develop", kind: "merge", from: "feature" },
    { lane: "hotfix", kind: "commit", from: "main", label: "fix" },
    {
      lane: "main",
      kind: "merge",
      from: "hotfix",
      tag: "1.0.1",
      conflict: conflicted(run, "hotfix-1.0.1", "main"),
    },
    ...(forgot(run)
      ? []
      : [
          {
            lane: "develop",
            kind: "merge",
            from: "hotfix",
            conflict: conflicted(run, "hotfix-1.0.1", "develop"),
          } as const,
        ]),
    { lane: "release", kind: "commit", from: "develop", label: "1.1.0" },
    {
      lane: "main",
      kind: "merge",
      from: "release",
      tag: "1.1.0",
      conflict: conflicted(run, "release-1.1.0", "main"),
    },
    { lane: "develop", kind: "merge", from: "release" },
  ];
}

/** The trunk history: short branches into main, tags on main, a cherry-pick onto release. */
export function trunkGraph(): readonly GraphStep[] {
  const short = (label: string): GraphStep[] => [
    { lane: "short", kind: "commit", from: "main", label },
    { lane: "main", kind: "merge", from: "short" },
  ];
  return [
    { lane: "main", kind: "commit", label: "0.9.0", tag: undefined },
    ...short("orders"),
    { lane: "main", kind: "commit", tag: "1.0.0" },
    ...short("coupon"),
    ...short("coupon"),
    ...short("coupon"),
    ...short("coupon"),
    ...short("express"),
    ...short("fix"),
    {
      lane: "release",
      kind: "commit",
      from: "main",
      tag: "1.0.1",
      label: "cherry-pick",
      conflict: conflictsOf("trunk").some((m) => m.command.startsWith("cherry-pick")),
    },
    { lane: "main", kind: "commit", tag: "1.1.0" },
  ];
}

export const TAGS = ["1.0.0", "1.0.1", "1.1.0"] as const;
export const won = (cents: number) => cents.toLocaleString("en-US");

export const THUMBNAIL = { periodMs: 8_000, stillAtMs: 6_800 } as const;

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const merged = result("gitflow");
  const missed = result("gitflow-forgot");
  const trunk = result("trunk");
  switch (scene) {
    case "model":
      return ok(merged.branchesLeft.includes("develop") && merged.commands.merge > 0);
    case "release":
      return ok(RELEASE_COMMANDS === 8 && merged.tags["1.0.0"].probe.shipping > 0);
    case "hotfix":
      return ok(
        merged.tags["1.0.1"].probe.shipping === 0 &&
          merged.tags["1.1.0"].probe.shipping === 0 &&
          conflictsOf("gitflow").length === 1 &&
          conflictsOf("gitflow")[0]!.into === "develop",
      );
    case "forgot":
      return ok(
        missed.tags["1.0.1"].probe.shipping === 0 &&
          missed.tags["1.1.0"].probe.shipping > 0 &&
          !missed.tags["1.1.0"].test.ok &&
          missed.releaseBranch!.test.ok &&
          !missed.releaseBranch!.guard.pass &&
          merged.releaseBranch!.guard.pass,
      );
    case "trunk":
      return ok(
        trunk.tags["1.0.1"].probe.shipping === 0 &&
          trunk.tags["1.1.0"].probe.shipping === 0 &&
          conflictsOf("trunk").length === 1 &&
          trunk.commands.total < merged.commands.total,
      );
  }
}
