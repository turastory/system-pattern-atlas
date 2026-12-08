import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  BUGS,
  countByLevel,
  RECORDED,
  SUITES,
} from "@/entities/pattern/catalog/test-pyramid/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/test-pyramid/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const field = (key: string, name: string): string =>
  new RegExp(`(?:^| )${name}=(\\S*)`).exec(meta[key] ?? "")?.[1] ?? "";
const num = (key: string, name: string): number => Number(field(key, name));
const list = (key: string, name = "list"): string[] => field(key, name).split(",").filter(Boolean);

describe("test-pyramid recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.actionlint).toBe(RECORDED.actionlint);
  });

  it("lists the tests of every suite and counts them per level", () => {
    for (const suite of SUITES) {
      expect(list(`tests_${suite}`), suite).toEqual(
        RECORDED.tests[suite].map((test) => `${test.pkg}:${test.name}`),
      );
      const levels = countByLevel(suite);
      expect(num(`shape_${suite}`, "total")).toBe(RECORDED.tests[suite].length);
      expect(num(`shape_${suite}`, "unit")).toBe(levels.Unit);
      expect(num(`shape_${suite}`, "service")).toBe(levels.Service);
      expect(num(`shape_${suite}`, "e2e")).toBe(levels.E2E);
    }
  });

  it("passes every suite, also over 30 repeated runs", () => {
    for (const suite of SUITES) {
      expect(meta[`test_${suite}`]).toBe("PASS");
      expect(meta[`repeat_${suite}`]).toBe("PASS runs=30");
    }
  });

  it("records the run time of each suite", () => {
    for (const suite of SUITES) {
      const time = RECORDED.timeUs[suite];
      expect(num(`time_${suite}`, "median_us"), suite).toBe(time.median);
      expect(num(`time_${suite}`, "min_us"), suite).toBe(time.min);
      expect(num(`time_${suite}`, "max_us"), suite).toBe(time.max);
    }
  });

  it("records the failing tests for every injected bug", () => {
    for (const bug of BUGS) {
      expect(field(`mutant_${bug}`, "pkg"), bug).toBe(RECORDED.bugPkg[bug]);
      for (const suite of SUITES) {
        const key = `bug_${bug}_${suite}`;
        const names: readonly string[] = RECORDED.failed[bug][suite];
        expect(list(key).toSorted(), key).toEqual([...names].toSorted());
        expect(num(key, "failed"), key).toBe(names.length);
        const inPkg = RECORDED.tests[suite].filter(
          (test) => names.includes(test.name) && test.pkg === RECORDED.bugPkg[bug],
        ).length;
        expect(num(key, "in_bug_pkg"), key).toBe(inPkg);
      }
    }
  });

  it("records what the refactor broke", () => {
    const { refactor } = RECORDED;
    expect(num("refactor_diff", "added")).toBe(refactor.added);
    expect(num("refactor_diff", "removed")).toBe(refactor.removed);
    for (const suite of SUITES) {
      const key = `refactor_${suite}`;
      expect(num(key, "failed"), key).toBe(refactor.failed[suite]);
      expect(num(key, "not_run"), key).toBe(refactor.notRun[suite]);
      expect(num(key, "referencing"), key).toBe(refactor.referencing[suite]);
      expect(
        list(key, "not_built_pkgs").filter((p) => p !== "-"),
        key,
      ).toEqual(refactor.notBuilt[suite]);
    }
    expect(list("refactor_unit", "undefined")).toEqual(refactor.undefinedNames);
  });

  it("ran both jobs of pyramid.yml on the Go example", () => {
    const unit = list("workflow_unit", "passed");
    expect(unit).toHaveLength(RECORDED.workflow.unit.passed);
    expect(unit.filter((name) => !name.includes("/"))).toHaveLength(
      RECORDED.workflow.unit.topLevel,
    );
    expect(list("workflow_unit", "skipped")).toEqual(RECORDED.workflow.unit.skipped);
    expect(list("workflow_e2e", "passed")).toHaveLength(RECORDED.workflow.e2e.passed);
    expect(field("workflow_e2e", "skipped")).toBe("-");
  });
});
