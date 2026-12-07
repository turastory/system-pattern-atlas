import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, RECORDED_ALERT, spansOf } from "@/entities/pattern/catalog/runbook/recordedRuns";

// Vitest runs from site/; the recorded runs are copied under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/runbook/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (name: string, step: string, metric: string) =>
  rows.find((row) => row[1] === name && row[2] === step && row[4] === metric)?.[5];

const CASES = {
  writtenCurrent: "written-current",
  writtenStale: "written-stale",
  execStale: "exec-stale",
  execCurrent: "exec-current",
} as const;

describe("runbook recorded runs", () => {
  it.each(Object.entries(CASES))("%s matches results.tsv", (name, recorded) => {
    const run = RECORDED[name as keyof typeof CASES];
    expect(cell(recorded, "-", "outcome")).toBe(run.outcome);
    for (const step of run.steps) {
      if (step.status === "skipped") {
        expect(cell(recorded, step.id, "command_ms")).toBeUndefined();
        continue;
      }
      expect(Number(cell(recorded, step.id, "command_ms"))).toBe(step.commandMs);
      if (step.operatorS > 0)
        expect(Number(cell(recorded, step.id, "operator_s_model"))).toBe(step.operatorS);
    }
    const total = cell(recorded, "-", recorded.startsWith("exec") ? "total_s" : "total_s_model");
    expect(Number(total)).toBeCloseTo(run.totalS, 0);
  });

  it("records the alert firing with its runbook link and the false alarm's error rate", () => {
    expect(Number(cell("fill-1", "-", "fired_after_ms"))).toBe(RECORDED_ALERT.firedAfterMs);
    expect(cell("fill-1", "-", "firing_runbook_url")).toBe(RECORDED_ALERT.runbookUrl);
    expect(cell("fill-1", "-", "firing_severity")).toBe(RECORDED_ALERT.severity);
    expect(Number(cell("written-stale", "-", "error_rate_after"))).toBe(
      RECORDED_ALERT.errorRateAfterFalseAlarm,
    );
    expect(rows.find((row) => row[4] === "stale_query_result_count")?.[5]).toBe("0");
  });

  it("lays the steps end to end", () => {
    const spans = spansOf(RECORDED.writtenCurrent);
    expect(spans[0]?.spans[0]).toEqual({ from: 0, to: 40, part: "operator" });
    expect(spans.at(-1)?.spans.at(-1)?.to).toBeCloseTo(217.4, 1);
    expect(spansOf(RECORDED.execStale)[1]?.spans).toEqual([]);
  });
});
