/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: vitest
 * coverage and StrykerJS on cart.ts with a weak suite and a strengthened one, the equivalent
 * mutant marked with a disable comment, and the time each run took. Nothing here is random;
 * mutants light up in source order.
 *
 * Thumbnail scenario (THUMBNAIL): the 29 mutants of cart.ts as cells, first under the weak suite
 * (9 stay red: survived) and then under the strengthened one (1 stays red). The viewer should
 * notice that both suites run every line, yet only the second kills almost every mutant.
 */
import {
  CODE_LINES,
  RECORDED,
  type MutantRecord,
  type Suite,
} from "@/entities/pattern/catalog/mutation-testing/recordedRuns";

export type SceneId = "coverage" | "weak" | "strong" | "equivalent" | "cost";

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_200 } as const;

export interface Row {
  readonly line: number;
  readonly code: string;
  readonly mutants: readonly MutantRecord[];
}

/** The source lines that have mutants, in order, with the suite's result for each mutant. */
export function rowsOf(suite: Suite): readonly Row[] {
  const lines = [...new Set(RECORDED.mutants[suite].map((m) => m.line))].toSorted((a, b) => a - b);
  return lines.map((line) => ({
    line,
    code: CODE_LINES[line] ?? "",
    mutants: RECORDED.mutants[suite].filter((m) => m.line === line),
  }));
}

export function counts(suite: Suite): { readonly killed: number; readonly survived: number } {
  const list = RECORDED.mutants[suite];
  return {
    killed: list.filter((m) => m.status === "Killed").length,
    survived: list.filter((m) => m.status === "Survived").length,
  };
}

/** Mutation score as Stryker defines it: detected / valid * 100 (no timeouts here). */
export function score(killed: number, survived: number): number {
  return Math.round((killed / (killed + survived)) * 10_000) / 100;
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { coverage, stryker, ignored, incremental, vitestMs } = RECORDED;
  switch (scene) {
    case "coverage":
      return ok(coverage.weak.lines === 100 && coverage.weak.branches === 100);
    case "weak":
      return ok(
        counts("weak").survived === stryker.weak.survived &&
          stryker.weak.survived > 0 &&
          stryker.weak.exit === 1,
      );
    case "strong":
      return ok(stryker.strong.survived === 1 && stryker.strong.exit === 0);
    case "equivalent":
      return ok(ignored.survived === 0 && ignored.ignored >= 1 && ignored.score === 100);
    case "cost":
      return ok(stryker.strong.ms > vitestMs.strong && incremental.reused === incremental.total);
  }
}

export const isSurvivor = (suite: Suite, line: number) =>
  RECORDED.mutants[suite].some((m) => m.line === line && m.status === "Survived");
