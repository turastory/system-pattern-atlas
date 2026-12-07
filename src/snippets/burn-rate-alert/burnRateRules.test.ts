import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/burn-rate-alert/burn-rate-rules.test.yml?raw";
import rules from "@/snippets/burn-rate-alert/burn-rate-rules.yml?raw";
import { RULES } from "@/snippets/burn-rate-alert/burnRate";

/*
 * research/verify/burn-rate-alert/run.sh runs `promtool check rules burn-rate-rules.yml` and
 * `promtool test rules burn-rate-rules.test.yml` (prom/prometheus:v3.8.0) and records the
 * results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/burn-rate-alert/results.tsv");
const doc = parse(rules);
const records = doc.groups[0].rules.map((rule: { record: string }) => rule.record);
const alert = (name: string) =>
  doc.groups[1].rules.find((rule: { alert: string }) => rule.alert === name);

describe("burn-rate-alert burn-rate-rules.yml", () => {
  it("records the error ratio over every window a pair reads", () => {
    for (const rule of RULES)
      for (const window of [rule.long, rule.short])
        expect(records).toContain(`job:slo_errors_per_request:ratio_rate${window}`);
  });

  it("pages and opens tickets at the burn rates burnRate.ts uses", () => {
    const page = alert("ErrorBudgetBurn");
    const ticket = alert("ErrorBudgetBurnSlow");
    for (const rule of RULES) {
      const target = rule.severity === "page" ? page : ticket;
      expect(target.labels.severity).toBe(rule.severity);
      for (const window of [rule.long, rule.short])
        expect(target.expr).toContain(
          `job:slo_errors_per_request:ratio_rate${window} > (${rule.burnRate} * 0.001)`,
        );
    }
    expect(page.for).toBeUndefined();
  });

  it("tests a sharp outage, a slow leak, a brief spike and a steady burn", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["burn-rate-rules.yml"]);
    const jobs = suite.tests.map(
      (test: { input_series: { series: string }[] }) =>
        test.input_series[0]!.series.match(/job="(\w+)"/)![1],
    );
    expect(jobs).toEqual(["sharp", "leak", "spike", "steady"]);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 7 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
