/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example through the
 * snippet's semver logic (snippets/semantic-versioning/semver.ts): which published version a
 * range picks, and what the consumer's format(1999) call did with the version npm installed.
 *
 * Thumbnail scenario (THUMBNAIL): the range ^1.2.0 over four published versions. First the fourth
 * is the breaking change labelled 1.4.0: the range picks it and the consumer fails. Then the same
 * change is labelled 2.0.0: it falls outside the range, 1.3.1 is picked and the consumer passes.
 * The viewer should notice that only the label changed.
 */
import {
  RECORDED,
  type NpmScenario,
} from "@/entities/pattern/catalog/semantic-versioning/recordedRuns";
import {
  bounds,
  maxSatisfying,
  next,
  satisfies,
  type Change,
} from "@/snippets/semantic-versioning/semver";

export const THUMBNAIL = { periodMs: 8_000, stillAtMs: 3_000 } as const;

export type SceneId = "numbers" | "caret" | "mislabel" | "major" | "lock" | "go";

/** The releases of chapter 1: each version is the previous one bumped for its change. */
export const RELEASES: readonly { readonly version: string; readonly change?: Change }[] = [
  { version: "1.2.0" },
  { version: "1.3.0", change: "feature" },
  { version: "1.3.1", change: "fix" },
  { version: "2.0.0", change: "breaking" },
];

export interface Pick {
  readonly published: readonly string[];
  readonly range: string;
  /** Versions inside the range, in published order. */
  readonly inRange: readonly string[];
  readonly chosen: string | undefined;
  readonly upper: string | undefined;
}

export function pickOf(scenario: NpmScenario): Pick {
  return {
    published: scenario.published,
    range: scenario.range,
    inRange: scenario.published.filter((v) => satisfies(v, scenario.range)),
    chosen: maxSatisfying(scenario.published, scenario.range),
    upper: bounds(scenario.range).upper,
  };
}

/** The breaking release in a scenario: the one whose code changed format's signature. */
export const BREAKING = new Set(["1.4.0", "2.0.0", "0.3.0"]);

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { npm, lock, goRun } = RECORDED;
  switch (scene) {
    case "numbers":
      return ok(
        RELEASES.every(
          (release, i) =>
            i === 0 ||
            (release.change !== undefined &&
              next(RELEASES[i - 1]?.version ?? "", release.change) === release.version),
        ),
      );
    case "caret": {
      const pick = pickOf(npm.major);
      return ok(pick.chosen === npm.major.installed && npm.major.check === "PASS");
    }
    case "mislabel": {
      const pick = pickOf(npm.mislabel);
      return ok(
        pick.chosen === "1.4.0" &&
          npm.mislabel.installed === "1.4.0" &&
          npm.mislabel.check === "FAIL" &&
          goRun.mislabel.check === "FAIL",
      );
    }
    case "major": {
      const pick = pickOf(npm.major);
      return ok(
        !pick.inRange.includes("2.0.0") &&
          npm.major.check === "PASS" &&
          RECORDED.outdated.latest === "2.0.0" &&
          npm.repair.installed === "1.5.0",
      );
    }
    case "lock":
      return ok(
        lock[1]?.installed === lock[0]?.installed &&
          lock[1]?.check === "PASS" &&
          lock[2]?.check === "FAIL",
      );
    case "go":
      return ok(
        goRun.mislabel.start === "v1.2.0" &&
          goRun.major.afterGet === "v1.3.1" &&
          goRun.nosuffix.error.includes("should be v0 or v1, not v2"),
      );
  }
}
