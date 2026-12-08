import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CODE_LINES, RECORDED } from "@/entities/pattern/catalog/mutation-testing/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/mutation-testing/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
) as Record<string, string>;
const pairs = (key: string): Record<string, number> =>
  Object.fromEntries(
    (results[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const [name, value] = pair.split("=") as [string, string];
        return [name, Number(value)];
      }),
  );

describe("mutation-testing recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(results.date).toBe(RECORDED.date);
    expect(results.node).toBe(RECORDED.node);
    expect(results.cpu).toBe(RECORDED.cpu);
    expect(results.vitest).toBe(RECORDED.vitest);
    expect(results.stryker).toBe(RECORDED.strykerVersion);
  });

  it("records coverage, test counts and plain vitest times", () => {
    for (const suite of ["weak", "strong"] as const) {
      expect(pairs(`coverage_${suite}`), suite).toEqual(RECORDED.coverage[suite]);
      expect(Number(results[`tests_${suite}`]), suite).toBe(RECORDED.tests[suite]);
      expect(Number(results[`vitest_ms_${suite}`]), suite).toBe(RECORDED.vitestMs[suite]);
    }
  });

  it("records each Stryker run", () => {
    for (const suite of ["weak", "strong"] as const) {
      const run = RECORDED.stryker[suite];
      expect(pairs(`stryker_${suite}`), suite).toMatchObject({
        mutants: run.mutants,
        killed: run.killed,
        survived: run.survived,
        score: run.score,
      });
      expect(Number(results[`stryker_exit_${suite}`]), suite).toBe(run.exit);
      expect(Number(results[`stryker_ms_${suite}`]), suite).toBe(run.ms);
      expect(Number(results[`tests_per_mutant_${suite}`]), suite).toBe(run.testsPerMutant);
      expect(results[`mutants_${suite}`], suite).toBe(
        RECORDED.mutants[suite].map((m) => `${m.line}:${m.mutator}:${m.status}`).join(","),
      );
    }
  });

  it("names the surviving mutants' lines", () => {
    for (const suite of ["weak", "strong"] as const) {
      // line|mutator|code|replacement; code may contain | and ;.
      const lines = (results[`survivors_${suite}`] ?? "")
        .split(/;(?=\d+\|)/)
        .map((s) => /^(\d+)\|(\w+)\|(.*)\|([^|]*)$/.exec(s)?.slice(1) ?? []);
      const survived = RECORDED.mutants[suite].filter((m) => m.status === "Survived");
      expect(lines.map(([line, mutator]) => `${line}:${mutator}`)).toEqual(
        survived.map((m) => `${m.line}:${m.mutator}`),
      );
      for (const [line, , code] of lines) expect(CODE_LINES[Number(line)]).toBe(code);
    }
  });

  it("records the incremental rerun and the run with the disable comment", () => {
    expect(results.incremental_reused).toBe(
      `${RECORDED.incremental.reused}/${RECORDED.incremental.total}`,
    );
    expect(Number(results.stryker_ms_incremental)).toBe(RECORDED.incremental.ms);
    expect(pairs("stryker_ignored")).toMatchObject({
      mutants: RECORDED.ignored.mutants,
      killed: RECORDED.ignored.killed,
      survived: RECORDED.ignored.survived,
      ignored: RECORDED.ignored.ignored,
      score: RECORDED.ignored.score,
    });
    expect(Number(results.stryker_exit_ignored)).toBe(RECORDED.ignored.exit);
  });
});
