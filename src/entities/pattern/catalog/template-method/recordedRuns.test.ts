import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/template-method/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/template-method/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const get = (key: string) => results.get(key);
const num = (key: string) => Number(get(key));

describe("template-method recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(get("date")).toBe(RECORDED.date);
    expect(get("node")).toBe(RECORDED.node);
    expect(get("go")).toBe(RECORDED.go);
    expect(get("typescript")).toBe(RECORDED.typescript);
  });

  it("copies the duplicated line counts", () => {
    const { dup } = RECORDED;
    expect(num("dup_copied_files")).toBe(dup.copiedFiles);
    expect(num("dup_copied_lines")).toBe(dup.copiedLines);
    expect(num("dup_copied_lines_in_all")).toBe(dup.copiedLinesInAll);
    expect(num("dup_copied_duplicated_lines")).toBe(dup.copiedDuplicatedLines);
    expect(num("dup_template_skeleton_lines")).toBe(dup.skeletonLines);
    expect(num("dup_template_steps_lines")).toBe(dup.stepsLines);
    expect(num("dup_template_steps_lines_in_all")).toBe(dup.stepsLinesInAll);
  });

  it("copies the tests before and after the skeleton fix", () => {
    for (const shape of ["copied", "template"] as const) {
      const t = RECORDED.tests[shape];
      expect(get(`tests_${shape}_before`)).toBe(`${t.before}/${t.total}`);
      expect(get(`tests_${shape}_after`)).toBe(`${t.after}/${t.total}`);
      expect(get(`tests_${shape}_after_failures`)).toBe("-");
      expect(get(`tests_${shape}_before_failures`)).toBe(
        ["users", "orders", "products"]
          .map((job) => `${job}:${RECORDED.tests.failedBefore}`)
          .join(";"),
      );
    }
    const { fix } = RECORDED;
    expect(get("fix_copied_files_edited")).toBe(fix.copiedFilesEdited.join(","));
    expect(num("fix_copied_lines_changed_ignoring_space")).toBe(fix.copiedLinesIgnoringSpace);
    expect(get("fix_template_files_edited")).toBe(fix.templateFilesEdited.join(","));
    expect(num("fix_template_lines_changed_ignoring_space")).toBe(fix.templateLinesIgnoringSpace);
  });

  it("copies the base class refactor", () => {
    const { fragile } = RECORDED;
    expect(num("fragile_base_rows_before")).toBe(fragile.baseRowsBefore);
    expect(num("fragile_base_rows_after")).toBe(fragile.baseRowsAfter);
    expect(num("fragile_rows_before")).toBe(fragile.rowsBefore);
    expect(num("fragile_rows_after")).toBe(fragile.rowsAfter);
    expect(num("fragile_audited_before")).toBe(fragile.auditedBefore);
    expect(num("fragile_audited_after")).toBe(fragile.auditedAfter);
    expect(num("fragile_base_lines_changed")).toBe(fragile.baseLinesChanged);
    expect(num("fragile_subclass_files_edited")).toBe(fragile.subclassFilesEdited);
    expect(num("hook_audited_before")).toBe(fragile.hookAuditedBefore);
    expect(num("hook_audited_after")).toBe(fragile.hookAuditedAfter);
  });

  it("copies the renamed hook runs", () => {
    const { rename } = RECORDED;
    const codes = (key: string) => (get(key) === "-" ? [] : (get(key) ?? "").split(","));
    expect(codes("rename_base_loose_tsc")).toHaveLength(rename.baseLooseTsc);
    expect(codes("rename_base_hooks_tsc")).toEqual(rename.baseHooksTsc);
    expect(codes("rename_loose_tsc")).toHaveLength(rename.looseTsc);
    expect(num("rename_loose_rows")).toBe(rename.looseRows);
    expect(num("rename_loose_without_currency")).toBe(rename.looseWithoutCurrency);
    expect(num("rename_before_without_currency")).toBe(rename.beforeWithoutCurrency);
    expect(codes("rename_hooks_tsc")).toEqual(rename.hooksTsc);
  });

  it("copies the Go shapes", () => {
    const { goShapes } = RECORDED;
    for (const key of ["funcs", "iface", "embed", "embed_via_iface"] as const) {
      const shape = goShapes[key === "embed_via_iface" ? "embedViaIface" : key];
      expect(num(`go_${key}_imported`), key).toBe(shape.imported);
      expect(num(`go_${key}_skipped`), key).toBe(shape.skipped);
      expect(get(`go_${key}_error`), key).toBe(shape.error ?? "-");
    }
    expect(num("go_embed_outer_parse_calls")).toBe(goShapes.embedOuterParseCalls);
    expect(num("go_embed_base_parse_calls")).toBe(goShapes.embedBaseParseCalls);
    expect(num("go_embed_via_iface_outer_parse_calls")).toBe(goShapes.embedViaIfaceOuterParseCalls);
    expect(get("go_tests_passed")).toBe(
      "TestEmbeddingDoesNotDispatch,TestEmbeddingThroughInterface,TestFuncStruct,TestInterface",
    );
  });
});
