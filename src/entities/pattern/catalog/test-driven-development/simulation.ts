/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: the bowling kata
 * committed one step at a time, the suite run after every commit, a later refactor, and the final
 * suite run against hand-made mutants. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL, the kata's commits s01 to s17): one cell per commit lights up in
 * order, red for a new failing test, blue when the code makes every test pass, amber for a
 * refactor, while the count of passing tests climbs from 0 to 9. The viewer should notice the
 * rhythm: every blue cell follows a red one.
 */
import {
  RECORDED,
  type Phase,
  type StepRun,
} from "@/entities/pattern/catalog/test-driven-development/recordedRuns";

export type SceneId = "list" | "cycle" | "safety" | "brittle" | "mutants";

const BEHAVIOR = "src/bowling.test.ts: ";
const HELPERS = "src/frames.test.ts: ";

/** The kata up to the end of the test list (s01 to s17). */
export const KATA = RECORDED.steps.filter((s) => !s.later);
/** The later refactor (s18 to s20), with the step before it. */
export const LATER = RECORDED.steps.filter(
  (s, index, all) => s.later || all[index + 1]?.later === true,
);

const titles = (names: readonly string[], file: string) =>
  names.filter((name) => name.startsWith(file)).map((name) => name.slice(file.length));

/** The behaviour tests at the end of the kata, in the order they were written. */
export const BEHAVIOR_TESTS = titles(RECORDED.steps.at(-1)!.passedTests, BEHAVIOR);
/** The helper tests that read exported internals (src/frames.test.ts). */
export const HELPER_TESTS = titles(
  RECORDED.steps.find((s) => s.id === "s12")!.passedTests,
  HELPERS,
);

export function behavior(step: StepRun) {
  const passed = titles(step.passedTests, BEHAVIOR);
  const failed = titles(step.failedTests, BEHAVIOR);
  return { passed, failed, listed: passed.length + failed.length + step.todo };
}

export function helpers(step: StepRun) {
  return {
    passed: titles(step.passedTests, HELPERS),
    failed: titles(step.failedTests, HELPERS),
  };
}

export type ItemState = "pass" | "fail" | "todo" | "absent";

/** Where the test list item `index` (a behaviour test) stood after `step`. */
export function itemState(step: StepRun, index: number): ItemState {
  const { passed, failed, listed } = behavior(step);
  const title = BEHAVIOR_TESTS[index];
  if (title === undefined || index >= listed) return "absent";
  if (failed.includes(title)) return "fail";
  if (passed.includes(title)) return "pass";
  return "todo";
}

export function phaseCounts(steps: readonly StepRun[]): Record<Phase, number> {
  const counts: Record<Phase, number> = { list: 0, red: 0, green: 0, refactor: 0, test: 0 };
  for (const s of steps) counts[s.phase] += 1;
  return counts;
}

/** The failure message of `title` in `step`, without the matcher suffix. */
export function failureOf(step: StepRun, title: string): string {
  const index = step.failedTests.indexOf(`${BEHAVIOR}${title}`);
  return (step.failures[index] ?? "").replace(" // Object.is equality", "");
}

const ratio = (value: string | null) => {
  const [covered = "0", total = "0"] = (value ?? "0/0").split("/");
  return { covered: Number(covered), total: Number(total) };
};

export function coverageOf(step: StepRun) {
  return { branches: ratio(step.branches), lines: ratio(step.lines) };
}

export const MUTANTS = RECORDED.mutants;
export const killed = () => MUTANTS.filter((m) => m.killed).length;

const byId = (id: string) => {
  const found = RECORDED.steps.find((s) => s.id === id);
  if (!found) throw new Error(`no step ${id}`);
  return found;
};

/** The commits each scene turns on. */
export const STEP = {
  firstTry: byId("s18"),
  fixed: byId("s19"),
  cleaned: byId("s20"),
  perfect: byId("s13"),
  discovered: byId("s14"),
  final: byId("s20"),
};

export const THUMBNAIL = {
  /** Each kata commit gets this long on the card. */
  slotMs: 360,
  holdMs: 1_600,
  get playMs() {
    return this.slotMs * KATA.length;
  },
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  get stillAtMs() {
    return this.playMs + 100;
  },
};

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const last = KATA.at(-1)!;
  switch (scene) {
    case "list":
      return ok(
        behavior(KATA[0]!).listed === BEHAVIOR_TESTS.length - 1 &&
          behavior(STEP.discovered).listed === BEHAVIOR_TESTS.length &&
          behavior(last).passed.length === BEHAVIOR_TESTS.length,
      );
    case "cycle":
      return ok(
        KATA.filter((s) => s.phase === "red").every((s) => s.failed > 0) &&
          KATA.filter((s) => s.phase === "green" || s.phase === "refactor").every(
            (s) => s.failed === 0,
          ) &&
          STEP.perfect.phase === "test" &&
          STEP.perfect.failed === 0,
      );
    case "safety":
      return ok(
        behavior(STEP.firstTry).failed.length === 1 &&
          behavior(STEP.fixed).failed.length === 0 &&
          failureOf(STEP.firstTry, behavior(STEP.firstTry).failed[0]!).includes("190"),
      );
    case "brittle":
      return ok(
        helpers(STEP.fixed).failed.length === HELPER_TESTS.length &&
          behavior(STEP.fixed).failed.length === 0 &&
          STEP.cleaned.failed === 0 &&
          helpers(STEP.cleaned).passed.length === 0,
      );
    case "mutants": {
      const { branches } = coverageOf(STEP.final);
      return ok(branches.covered === branches.total && killed() < MUTANTS.length);
    }
  }
}
