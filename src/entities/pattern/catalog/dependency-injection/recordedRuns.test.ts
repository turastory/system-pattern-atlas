import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, TESTS } from "@/entities/pattern/catalog/dependency-injection/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/dependency-injection/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const get = (key: string) => results.get(key);
const failed = (key: string) =>
  get(key) === "-" ? [] : (get(key) ?? "").split(";").map((item) => item.split(":")[0]);

describe("dependency-injection recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(get("date")).toBe(RECORDED.date);
    expect(get("node")).toBe(RECORDED.node);
    expect(get("go")).toBe(RECORDED.go);
    expect(get("typescript")).toBe(RECORDED.typescript);
    expect(get("golangci_lint")).toBe(RECORDED.golangciLint);
    expect(Number(get("repeat"))).toBe(RECORDED.repeat);
    expect(Number(get("cases"))).toBe(TESTS.length);
  });

  it("copies the TypeScript test runs", () => {
    const { ts } = RECORDED;
    expect(get("ts_hidden_no_infra_passed")).toBe(`${ts.hiddenNoInfra.passed}/6`);
    expect(failed("ts_hidden_no_infra_failures")).toEqual(ts.hiddenNoInfra.failed);
    expect(get("ts_hidden_infra_passed")).toBe(`${ts.hiddenInfra.passed}/6`);
    expect(failed("ts_hidden_infra_failures")).toEqual(ts.hiddenInfra.failed);
    expect(Number(get("ts_hidden_infra_median_ms"))).toBe(ts.hiddenInfra.medianMs);
    expect(get("ts_injected_fakes_passed")).toBe(`${ts.injectedFakes.passed}/6`);
    expect(failed("ts_injected_fakes_failures")).toEqual([]);
    expect(Number(get("ts_injected_fakes_median_ms"))).toBe(ts.injectedFakes.medianMs);
    expect(get("ts_injected_integration_passed")).toBe(`${ts.injectedIntegration.passed}/6`);
    expect(Number(get("ts_injected_integration_median_ms"))).toBe(ts.injectedIntegration.medianMs);
  });

  it("copies the Go test runs and build", () => {
    const { goRuns } = RECORDED;
    expect(get("go_hidden_no_infra_passed")).toBe(
      `${goRuns.hiddenNoInfra.passed}/${goRuns.hiddenNoInfra.total}`,
    );
    expect(get("go_hidden_infra_passed")).toBe(
      `${goRuns.hiddenInfra.passed}/${goRuns.hiddenInfra.total}`,
    );
    expect(get("go_hidden_infra_failed")).toBe(goRuns.hiddenInfra.failed);
    expect(get("go_injected_passed")).toBe(`${goRuns.injected.passed}/${goRuns.injected.total}`);
    expect(get("go_newdep_build")).toBe(goRuns.newDepBuild);
  });

  it("copies the mailer swap", () => {
    const { swap } = RECORDED;
    const list = (key: string) => (get(key) ?? "").split(",");
    expect(list("swap_hidden_new_sites")).toEqual(swap.hiddenNewSites);
    expect(list("swap_hidden_files_edited")).toEqual(swap.hiddenFilesEdited);
    expect(list("swap_hidden_files_added")).toEqual(swap.hiddenFilesAdded);
    expect(Number(get("swap_hidden_edited_lines"))).toBe(swap.hiddenEditedLines);
    expect(list("swap_injected_files_edited")).toEqual(swap.injectedFilesEdited);
    expect(list("swap_injected_files_added")).toEqual(swap.injectedFilesAdded);
    expect(Number(get("swap_injected_edited_lines"))).toBe(swap.injectedEditedLines);
    expect(get("swap_hidden_result")).toBe("created/outbox=1");
    expect(get("swap_injected_result")).toBe("created/outbox=1");
  });

  it("copies when each wiring found the missing dependency", () => {
    const { wiring } = RECORDED;
    expect((get("wire_requests") ?? "").split(",")).toEqual(wiring.requests);
    expect(get("wire_base_tsc_errors")).toBe("0");
    expect(get("wire_base_failed_at")).toBe("0");
    expect(Number(get("wire_manual_tsc_errors"))).toBe(wiring.manualTscErrors);
    expect(get("wire_manual_tsc_first")).toBe(wiring.manualTscFirst);
    expect(Number(get("wire_container_tsc_errors"))).toBe(wiring.containerTscErrors);
    expect(get("wire_container_startup")).toBe(wiring.containerStartup);
    expect(Number(get("wire_locator_tsc_errors"))).toBe(wiring.locatorTscErrors);
    expect(get("wire_locator_startup")).toBe(wiring.locatorStartup);
    expect(Number(get("wire_locator_failed_at"))).toBe(wiring.locatorFailedAt);
    expect(get("wire_locator_error")).toBe(wiring.locatorError);
    expect(Number(get("wire_manual_root_lines"))).toBe(wiring.manualRootLines);
    expect(Number(get("wire_container_root_lines"))).toBe(wiring.containerRootLines);
    expect(Number(get("wire_container_lines"))).toBe(wiring.containerLines);
    expect(Number(get("wire_container_registrations"))).toBe(wiring.containerRegistrations);
    expect(Number(get("wire_manual_constructor_calls"))).toBe(wiring.manualConstructorCalls);
  });

  it("copies the lint run", () => {
    expect(get("lint_hidden")).toBe(RECORDED.lint.hidden);
    expect(get("lint_injected_and_root")).toBe(RECORDED.lint.injectedAndRoot);
  });
});
