import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  OPERATIONS,
  RECORDED,
  wrongAfterKind,
} from "@/entities/pattern/catalog/composite/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/composite/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );
const num = (key: string, field: string) => Number(fields(key)[field]);

describe("composite recorded runs match results.tsv", () => {
  it("records the date, versions and a passing lab", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.node).toBe(RECORDED.node);
    expect(meta.tsc).toBe(RECORDED.tsc);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
    expect(meta.test).toBe("PASS");
  });

  it("copies the switch counts and the declaration diffs", () => {
    for (const variant of ["switchy", "comp"] as const) {
      expect(num(`count_${variant}`, "type_switches")).toBe(RECORDED.count[variant].typeSwitches);
      expect(num(`count_${variant}`, "case_clauses")).toBe(RECORDED.count[variant].caseClauses);
    }
    const { diff } = RECORDED;
    expect(num("diff_kind_switchy", "changed")).toBe(diff.kindSwitchy.changed);
    expect(num("diff_kind_switchy", "added")).toBe(diff.kindSwitchy.added);
    expect(num("diff_kind_comp", "changed")).toBe(diff.kindComp.changed);
    expect(num("diff_kind_comp", "added")).toBe(diff.kindComp.added);
    expect(num("diff_kind_comp", "files_changed")).toBe(diff.kindComp.filesChanged);
    expect(num("diff_kind_comp", "files_added")).toBe(diff.kindComp.filesAdded);
    expect(num("diff_kindfix_switchy", "changed")).toBe(diff.kindfixSwitchy.changed);
    expect(num("diff_kindfix_switchy", "files_changed")).toBe(diff.kindfixSwitchy.filesChanged);
    expect(fields("diff_kindfix_switchy").changed_list).toBe(
      "func:Count,func:Price,func:Render,func:Weight",
    );
    expect(num("diff_op_switchy", "changed")).toBe(diff.opSwitchy.changed);
    expect(num("diff_op_switchy", "added")).toBe(diff.opSwitchy.added);
    expect(num("diff_op_comp", "changed")).toBe(diff.opComp.changed);
    expect(num("diff_op_comp", "added")).toBe(diff.opComp.added);
    expect(num("diff_op_comp", "files_changed")).toBe(diff.opComp.filesChanged);
  });

  it("copies the cart totals, and three of four operations went wrong", () => {
    const keys = {
      beforeComp: "totals_before_comp",
      kindComp: "totals_kind_comp",
      kindSwitchy: "totals_kind_switchy",
      kindfixSwitchy: "totals_kindfix_switchy",
    } as const;
    for (const [name, key] of Object.entries(keys)) {
      const row = RECORDED.totals[name as keyof typeof keys];
      expect(num(key, "price")).toBe(row.price);
      expect(num(key, "weight")).toBe(row.weight);
      expect(num(key, "count")).toBe(row.count);
      expect(num(key, "lines")).toBe(row.lines);
    }
    expect(num("totals_kind_switchy", "wrong_ops")).toBe(RECORDED.totals.kindSwitchy.wrongOps);
    expect(OPERATIONS.filter(wrongAfterKind)).toHaveLength(RECORDED.totals.kindSwitchy.wrongOps);
  });

  it("copies the compile error, the linter and the TypeScript runs", () => {
    expect(meta.build_missing_comp).toBe(
      `errors=${RECORDED.missing.errors} missing_method=${RECORDED.missing.method}`,
    );
    expect(num("lint_before", "issues")).toBe(RECORDED.lint.before);
    expect(num("lint_kind", "issues")).toBe(RECORDED.lint.kind);
    expect(num("lint_kindfix", "issues")).toBe(RECORDED.lint.kindfix);
    expect(meta.ts_transparent).toBe("errors=0 codes=none");
    expect(meta.ts_safe).toBe(`errors=1 codes=${RECORDED.ts.safe.code}`);
    expect(meta.ts_runtime_transparent).toBe(
      `result=threw message="${RECORDED.ts.runtimeTransparent}"`,
    );
    expect(num("ts_depth", "max_recursive_depth")).toBe(RECORDED.ts.maxRecursiveDepth);
    expect(num("ts_depth", "first_failing_depth")).toBe(RECORDED.ts.firstFailingDepth);
    expect(num("ts_depth", "iterative_depth")).toBe(RECORDED.ts.iterativeDepth);
    expect(fields("ts_depth").iterative_ok).toBe("true");
  });

  it("copies the benchmark medians", () => {
    for (const variant of ["Recursive", "Iterative"] as const)
      for (const depth of [10, 1000, 100000] as const) {
        expect(num(`bench_${variant}_${depth}`, "runs")).toBe(6);
        expect(num(`bench_${variant}_${depth}`, "median_ns_per_node")).toBe(
          RECORDED.bench[variant][depth],
        );
      }
  });
});
