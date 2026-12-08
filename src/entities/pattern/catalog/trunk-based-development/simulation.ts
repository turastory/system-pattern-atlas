/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: three
 * developers change a Go checkout package for five days, once on feature branches merged when the
 * work is done and once on branches merged the same day, with a feature flag and branch by
 * abstraction for unfinished work. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): two rows over days 1 to 5. On the feature row two long branches
 * collect commits and merge late, the last one with a red conflict mark; on the trunk row every
 * commit drops into main the same day. The viewer should notice the long branches merging late
 * with conflicts while trunk takes small merges every day.
 */
import { RESULTS } from "@/entities/pattern/catalog/trunk-based-development/recordedRuns";

export type Mode = "feature" | "trunk";
export type Dev = "ana" | "ben" | "cho";
export type SceneId = "feature" | "trunk" | "flag" | "abstraction" | "cost";

export const DEVS: readonly Dev[] = ["ana", "ben", "cho"];
export const DAYS = [1, 2, 3, 4, 5] as const;

export interface Merge {
  readonly mode: Mode;
  readonly day: number;
  readonly dev: Dev;
  readonly branch: string;
  readonly changes: readonly string[];
  readonly commits: number;
  readonly behind: number;
  readonly ageHours: number;
  readonly divergence: {
    readonly branchLines: number;
    readonly trunkLines: number;
    readonly sharedFiles: readonly string[];
  };
  readonly conflicts: Readonly<Record<string, { readonly ours: number; readonly theirs: number }>>;
  readonly conflictLines: number;
  readonly ageCheck: { readonly pass: boolean; readonly line: string };
  readonly test: {
    readonly ok: boolean;
    readonly tests: number;
    readonly failed: readonly string[];
  };
}

export interface Quote {
  readonly coupon: boolean;
  readonly total: number;
  readonly shipping: number;
}
export interface Probe {
  readonly day: number;
  readonly off: Quote;
  readonly on: Quote;
}

const rows = RESULTS as unknown as Readonly<Record<string, unknown>>;
const withPrefix = <T>(prefix: string): T[] =>
  Object.entries(rows)
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value as T);

/** The merges of a history, in the order they happened. */
export const merges = (mode: Mode): readonly Merge[] => withPrefix<Merge>(`${mode}_merge_`);
/** The evening probe of each day: SAVE90 on a 50,000 cart, flag off and on. */
export const probes = (mode: Mode): readonly Probe[] => withPrefix<Probe>(`${mode}_probe_`);

export const SUMMARY = { feature: RESULTS.feature_summary, trunk: RESULTS.trunk_summary } as const;

export function mergeOf(mode: Mode, dev: Dev, day: number): Merge | undefined {
  return merges(mode).find((m) => m.dev === dev && m.day === day);
}

/** Days the branch that merged on `merge.day` got its commits, one a day. */
export function commitDays(merge: Merge): number[] {
  return Array.from({ length: merge.commits }, (_, i) => merge.day - merge.commits + 1 + i);
}

export const COUPON_BRANCH = mergeOf("feature", "ana", 5)!;
export const PRICING_BRANCH = mergeOf("feature", "ben", 3)!;
/** ben's branch-by-abstraction steps on trunk, days 1 to 4. */
export const ABSTRACTION_STEPS = merges("trunk").filter((m) => m.dev === "ben");
export const FLAG_REFS = RESULTS.trunk_flag_refs_d5;
export const FLAG_REF_COUNT = FLAG_REFS.reduce((n, f) => n + f.refs, 0);
export const CLEANUP = RESULTS.trunk_flag_cleanup;
export const MAX_AGE = RESULTS.max_age_hours.workflow;
/** The day the 30% cap reached main (plan order), and the first day the coupon code was on it. */
export const CAP_DAY = RESULTS.plan.ana.findIndex((what) => what.startsWith("cap")) + 1;
export const APPLY_DAY = RESULTS.plan.ana.findIndex((what) => what.startsWith("apply")) + 1;

export const won = (cents: number) => cents.toLocaleString("en-US");

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_000 } as const;

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const feature = SUMMARY.feature;
  const trunk = SUMMARY.trunk;
  switch (scene) {
    case "feature":
      return ok(
        COUPON_BRANCH.conflictLines > 0 &&
          !COUPON_BRANCH.ageCheck.pass &&
          !PRICING_BRANCH.ageCheck.pass &&
          feature.longLived.length === 2,
      );
    case "trunk":
      return ok(
        trunk.conflictedMerges === 0 &&
          trunk.longLived.length === 0 &&
          merges("trunk").every((m) => m.ageCheck.pass && m.test.ok) &&
          trunk.merges === 2 * feature.merges,
      );
    case "flag": {
      const off = probes("trunk").every((p) => p.off.total === 50000);
      const early = probes("trunk").filter((p) => p.day >= APPLY_DAY && p.day < CAP_DAY);
      return ok(off && early.length > 0 && early.every((p) => p.on.total === 5000));
    }
    case "abstraction":
      return ok(ABSTRACTION_STEPS.length === 4 && ABSTRACTION_STEPS.every((m) => m.test.ok));
    case "cost":
      return ok(
        FLAG_REF_COUNT > 0 &&
          RESULTS.trunk_flag_refs_d6.length === 0 &&
          CLEANUP.test.ok &&
          trunk.testsFlagOn.ok &&
          trunk.tests.ok,
      );
  }
}
