/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: one Go checkout
 * service tested three ways (cone, unit, pyramid). Every test is one cell in a row for its level
 * (E2E on top, Service, Unit at the bottom), so a suite's shape is visible; an injected bug turns
 * the tests that failed red. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): the cone suite (wide E2E row) beside the pyramid suite (wide
 * Unit row). The cap bug lands in pricing, outlined in the Unit row of both. The viewer should
 * notice that the cone's failures light up in the E2E row, away from the bug, while the
 * pyramid's light up in the row that holds it.
 */
import {
  BUGS,
  bugResult,
  countByLevel,
  RECORDED,
  SUITES,
  type Bug,
  type Suite,
} from "@/entities/pattern/catalog/test-pyramid/recordedRuns";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000, bug: "cap" as Bug } as const;

export type SceneId = "cone" | "coneBugs" | "unitBugs" | "pyramidBugs" | "refactor" | "pipeline";

/** The suite a bug scene replays. */
export const BUG_SCENE_SUITE = {
  coneBugs: "cone",
  unitBugs: "unit",
  pyramidBugs: "pyramid",
} as const satisfies Record<string, Suite>;

export interface SuiteBugSummary {
  readonly caught: number;
  readonly failed: number;
  readonly inBugPkg: number;
}

/** Bugs caught, tests failed and failed tests in the bug's package, over the four bugs. */
export function suiteSummary(suite: Suite): SuiteBugSummary {
  const results = BUGS.map((bug) => bugResult(bug, suite));
  return {
    caught: results.filter((result) => result.caught).length,
    failed: results.reduce((sum, result) => sum + result.failed, 0),
    inBugPkg: results.reduce((sum, result) => sum + result.inBugPkg, 0),
  };
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "cone": {
      const cone = countByLevel("cone");
      return ok(cone.E2E > cone.Unit + cone.Service);
    }
    case "coneBugs":
      return ok(
        suiteSummary("cone").caught === BUGS.length &&
          bugResult("cap", "cone").inBugPkg === 0 &&
          bugResult("boundary", "cone").inBugPkg === 0,
      );
    case "unitBugs":
      return ok(
        bugResult("cap", "unit").inBugPkg > 0 &&
          bugResult("boundary", "unit").inBugPkg > 0 &&
          !bugResult("wiring", "unit").caught &&
          !bugResult("save", "unit").caught,
      );
    case "pyramidBugs": {
      const pyramid = suiteSummary("pyramid");
      return ok(
        pyramid.caught === BUGS.length &&
          BUGS.every((bug) => bugResult(bug, "pyramid").inBugPkg > 0) &&
          pyramid.failed < suiteSummary("cone").failed,
      );
    }
    case "refactor": {
      const { notRun, failed } = RECORDED.refactor;
      return ok(
        notRun.unit > 0 &&
          SUITES.every((suite) => failed[suite] === 0) &&
          notRun.cone === 0 &&
          notRun.pyramid === 0,
      );
    }
    case "pipeline": {
      const { unit, e2e } = RECORDED.workflow;
      return ok(unit.skipped.length === 1 && e2e.passed === 1 && unit.passed > e2e.passed);
    }
  }
}
