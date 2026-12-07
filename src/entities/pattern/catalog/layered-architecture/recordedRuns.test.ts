import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/layered-architecture/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/layered-architecture/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const get = (key: string) => results.get(key);
const list = (key: string) => (get(key) ?? "").split(",");

describe("layered-architecture recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(get("date")).toBe(RECORDED.date);
    expect(get("node")).toBe(RECORDED.node);
    expect(get("go")).toBe(RECORDED.go);
    expect(get("typescript")).toBe(RECORDED.typescript);
    expect(get("eslint")).toBe(RECORDED.eslint);
    expect(get("golangci_lint")).toBe(RECORDED.golangciLint);
  });

  it("copies the rule change", () => {
    const { rule } = RECORDED;
    expect(Number(get("rule_points"))).toBe(rule.points);
    expect(Number(get("rule_mixed_copies"))).toBe(rule.mixedCopies);
    expect(Number(get("rule_layered_copies"))).toBe(rule.layeredCopies);
    expect(get("rule_before_mixed")).toBe(rule.before);
    expect(get("rule_before_layered")).toBe(rule.before);
    expect(get("rule_one_copy_mixed")).toBe(rule.oneCopyChanged);
    expect(get("rule_after_mixed")).toBe(rule.after);
    expect(get("rule_after_layered")).toBe(rule.after);
    expect(list("rule_mixed_files_edited")).toEqual(rule.mixedFilesEdited);
    expect(list("rule_layered_files_edited")).toEqual(rule.layeredFilesEdited);
  });

  it("copies the pass-through counts, closed and open", () => {
    const { closed, open } = RECORDED;
    expect(Number(get("ts_closed_business_methods"))).toBe(closed.businessMethods);
    expect(list("ts_closed_pass_through_names")).toEqual(closed.passThrough);
    expect(Number(get("go_business_methods"))).toBe(closed.goBusinessMethods);
    expect(list("go_pass_through_names")).toEqual(closed.goPassThrough);
    expect(Number(get("ts_closed_presentation_files_importing_data"))).toBe(0);
    expect(Number(get("ts_open_business_methods"))).toBe(open.businessMethods);
    expect(Number(get("ts_open_pass_through"))).toBe(open.passThrough);
    expect(list("ts_open_presentation_files_importing_data")).toEqual(
      open.presentationFilesImportingData,
    );
    expect(Number(get("relaxed_closed_eslint_errors"))).toBe(open.closedEslintErrors);
    expect(Number(get("relaxed_open_eslint_errors"))).toBe(open.openEslintErrors);
  });

  it("copies the new field", () => {
    const { field } = RECORDED;
    expect(list("field_mixed_files_edited")).toEqual(field.mixedFilesEdited);
    expect(Number(get("field_mixed_lines"))).toBe(field.mixedLines);
    expect(list("field_layered_files_edited")).toEqual(field.layeredFilesEdited);
    expect(Number(get("field_layered_lines"))).toBe(field.layeredLines);
    expect(get("field_layered_response_nickname")).toBe("kk");
    expect(get("field_mixed_response_nickname")).toBe("kk");
    expect(get("tsc_field_errors")).toBe("0");
  });

  it("copies the upward import checks", () => {
    const { upward } = RECORDED;
    expect(Number(get("upward_tsc_errors"))).toBe(upward.tscErrors);
    expect(Number(get("upward_closed_eslint_errors"))).toBe(upward.eslintErrors);
    expect(get("upward_closed_eslint_messages")).toBe(upward.eslintMessage);
    expect(get("go_upward_build")).toBe(upward.goBuild);
    expect(get("go_upward_lint")).toBe(upward.goLint);
    expect(get("go_cycle_build")).toBe(upward.goCycleBuild);
    expect(get("go_base_lint")).toBe("0 issues.");
    expect(get("go_config_verify")).toBe("ok");
  });

  it("copies the benchmark", () => {
    expect(Number(get("go_bench_through_layers_ns"))).toBe(RECORDED.bench.throughLayersNs);
    expect(Number(get("go_bench_repository_direct_ns"))).toBe(RECORDED.bench.repositoryDirectNs);
  });
});
