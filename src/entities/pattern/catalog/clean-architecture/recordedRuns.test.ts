import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CLEAN_IMPORTS,
  CLEAN_PACKAGES,
  dependentsOf,
  LAYERED_IMPORTS,
  LAYERED_PACKAGES,
  LINT,
  RETESTS,
  SIZE,
} from "@/entities/pattern/catalog/clean-architecture/recordedRuns";

// Vitest runs from site/; the recorded run is copied under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/clean-architecture/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const get = (key: string) => results.get(key);
const closure = <T extends string>(imports: Readonly<Record<T, readonly T[]>>, from: T): T[] => {
  const seen = new Set<T>();
  const visit = (pkg: T) => {
    for (const next of imports[pkg]) {
      if (seen.has(next)) continue;
      seen.add(next);
      visit(next);
    }
  };
  visit(from);
  return [...seen].toSorted();
};
const listed = (key: string) => {
  const value = get(key);
  return value === "-" || value === undefined ? [] : value.split(",").toSorted();
};

describe("clean-architecture recorded runs", () => {
  it("records the tools", () => {
    expect(get("go")).toBe("go1.26.0");
    expect(get("golangci_lint")).toBe(LINT.version);
    expect(get("tests_layered")).toBe("3/3 ok");
    expect(get("tests_clean")).toBe("6/6 ok");
  });

  it.each(CLEAN_PACKAGES)("clean %s imports what go list -deps reports", (pkg) => {
    expect(closure(CLEAN_IMPORTS, pkg)).toEqual(listed(`deps_clean_${pkg}`));
  });

  it.each(LAYERED_PACKAGES)("layered %s imports what go list -deps reports", (pkg) => {
    expect(closure(LAYERED_IMPORTS, pkg)).toEqual(listed(`deps_layered_${pkg}`));
  });

  it.each(Object.entries(RETESTS))("%s reran the recorded packages", (name, run) => {
    const key = name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    expect(get(`retest_${key}`)).toBe(`${run.reran.length}/${run.total}`);
    expect(listed(`retest_${key}_packages`)).toEqual([...run.reran].toSorted());
  });

  it("counts every package as depending on the entity, though Go reran four", () => {
    expect(dependentsOf("entity")).toHaveLength(6);
    expect(RETESTS.cleanEntity.reran).toHaveLength(4);
    expect(dependentsOf("adapter/gateway").toSorted()).toEqual([...RETESTS.cleanGateway.reran]);
  });

  it("records the lint runs", () => {
    expect(get("config_verify")).toBe("ok");
    expect(get("lint_clean")).toBe(LINT.clean);
    for (const violation of LINT.violations) {
      expect(get(`violation_${violation.name}_go_build`)).toBe(LINT.goBuild);
      expect(get(`violation_${violation.name}_lint`)).toBe(
        `${violation.file}: import '${violation.importPath}' is not allowed from list '${violation.list}': ${violation.desc} (depguard)`,
      );
    }
  });

  it("records the size of both variants", () => {
    for (const variant of ["layered", "clean"] as const)
      for (const [metric, value] of Object.entries(SIZE[variant]))
        expect(Number(get(`size_${variant}_${metric}`)), `${variant} ${metric}`).toBe(value);
  });
});
