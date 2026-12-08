import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/continuous-integration/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/continuous-integration/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const json = (key: string): Record<string, unknown> =>
  JSON.parse(rows[key] ?? "null") as Record<string, unknown>;

describe("continuous-integration recorded runs match results.tsv", () => {
  it("records the date, versions and the workflow's steps", () => {
    expect(rows.date).toBe(RECORDED.date);
    expect(rows.go).toBe(RECORDED.go);
    expect(rows.git).toBe(RECORDED.git);
    expect(rows.cpu).toBe(RECORDED.cpu);
    expect(rows.actionlint).toBe(RECORDED.actionlint);
    expect(rows.actionlint_result).toBe(RECORDED.actionlintResult);
    expect((JSON.parse(rows.steps ?? "[]") as { Name: string }[]).map((s) => s.Name)).toEqual(
      RECORDED.steps,
    );
    expect(json("plan")).toEqual(RECORDED.plan);
  });

  it("copies every merge and branch build of both histories", () => {
    for (const mode of ["daily", "weekly"] as const) {
      const run = RECORDED[mode];
      const merges = Object.keys(rows).filter((key) => key.startsWith(`${mode}_merge_`));
      expect(merges).toHaveLength(run.merges.length);
      for (const merge of run.merges)
        expect(
          json(`${mode}_merge_d${merge.day}_${merge.dev}`),
          `${merge.day} ${merge.dev}`,
        ).toEqual({ mode, ...merge });
      for (const build of run.branches)
        expect(json(`${mode}_branch_d${build.day}_${build.dev}`)).toEqual({
          green: build.green,
          failedStep: build.failedStep,
        });
      expect(json(`${mode}_summary`)).toMatchObject(run.summary);
    }
  });

  it("copies the untested change's build", () => {
    expect(json("untested_dan_d3")).toMatchObject(RECORDED.untested);
  });
});
