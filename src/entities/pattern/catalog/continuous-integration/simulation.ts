/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: four developers
 * change a small Go module for five days, once merging into main every day and once merging
 * week-long branches on day 5, every merge passing the run: steps of ci.yml first. Nothing here is
 * random.
 *
 * Thumbnail scenario (THUMBNAIL): two rows over days 1 to 5. On the daily row four merges land
 * every day and a few carry a small red conflict mark; on the weekly row nothing lands until day 5,
 * when four merges arrive at once with taller marks. The viewer should notice that the same work
 * merged once a week left more lines in conflict, all at the end.
 */
import {
  RECORDED,
  type Dev,
  type Merge,
  type ModeRun,
} from "@/entities/pattern/catalog/continuous-integration/recordedRuns";

export type Mode = "daily" | "weekly";
export type SceneId = "weekly" | "daily" | "semantic" | "gate" | "untested";

export const DEVS: readonly Dev[] = ["ana", "ben", "cho", "dan"];
export const DAYS = [1, 2, 3, 4, 5] as const;

export const run = (mode: Mode): ModeRun => RECORDED[mode];

/** Lines a merge left in conflict, both sides counted. */
export function conflictLines(merge: Merge): number {
  return Object.values(merge.conflicts).reduce((n, c) => n + c.ours + c.theirs, 0);
}

export function mergeOf(mode: Mode, day: number, dev: Dev): Merge | undefined {
  return run(mode).merges.find((m) => m.day === day && m.dev === dev);
}

/** The red integration builds, with the merge each one stopped. */
export function redBuilds(mode: Mode) {
  return run(mode).merges.flatMap((merge) =>
    merge.builds.filter((b) => !b.green).map((b) => ({ merge, build: b })),
  );
}

/** Call sites of the renamed price function the developer had to fix, per mode. */
export function staleCallSites(mode: Mode): number {
  return run(mode)
    .merges.flatMap((m) => m.fixes)
    .filter((f) => f.what.startsWith("price.Total"))
    .reduce((n, f) => n + f.sites, 0);
}

/** The day each semantic conflict was found, per mode. */
export function foundOn(mode: Mode, step: "Vet" | "Test"): number {
  const found = redBuilds(mode).find(({ build }) => build.failedStep === step);
  if (!found) throw new Error(`no red ${step} build in ${mode}`);
  return found.merge.day;
}

/** Days the cho changes that call the price function were written on. */
export const CALLER_DAYS = RECORDED.plan.cho
  .map((change, index) => ({ change, day: index + 1 }))
  .filter(({ change }) => change.includes("calling the price function"))
  .map(({ day }) => day);

/** Day ben added the test at the free shipping line, and day dan moved the line. */
export const EDGE_TEST_DAY = RECORDED.plan.ben.findIndex((c) => c.startsWith("test:")) + 1;
export const LINE_MOVED_DAY =
  RECORDED.plan.dan.findIndex((c) => c.startsWith("config FreeShippingCents")) + 1;
export const RENAME_DAY = RECORDED.plan.ana.findIndex((c) => c.startsWith("rename")) + 1;

/** Branch builds that were red: a developer's own branch already failing before the merge. */
export const redBranchBuilds = (mode: Mode) => run(mode).branches.filter((b) => !b.green);

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_000 } as const;

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const daily = run("daily").summary;
  const weekly = run("weekly").summary;
  switch (scene) {
    case "weekly":
      return ok(weekly.greenBranchBuilds === weekly.branchBuilds && weekly.conflictedMerges >= 2);
    case "daily":
      return ok(daily.lines < weekly.lines && daily.merges > weekly.merges);
    case "semantic":
      return ok(
        foundOn("daily", "Vet") === RENAME_DAY &&
          foundOn("weekly", "Vet") === 5 &&
          staleCallSites("daily") < staleCallSites("weekly") &&
          foundOn("daily", "Test") === LINE_MOVED_DAY &&
          foundOn("weekly", "Test") === 5,
      );
    case "gate":
      return ok(
        daily.redIntegrationBuilds > 0 &&
          run("daily").merges.every((m) => m.builds.at(-1)?.green === true) &&
          daily.mainBuild &&
          weekly.mainBuild,
      );
    case "untested":
      return ok(
        RECORDED.untested.green &&
          redBuilds("daily").some(({ build }) => build.failedStep === "Test"),
      );
  }
}
