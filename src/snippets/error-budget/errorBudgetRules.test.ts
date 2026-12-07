import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/error-budget/error-budget-rules.test.yml?raw";
import rules from "@/snippets/error-budget/error-budget-rules.yml?raw";

/*
 * research/verify/error-budget/run.sh runs `promtool check rules error-budget-rules.yml` and
 * `promtool test rules error-budget-rules.test.yml` (prom/prometheus:v3.8.0) and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/error-budget/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("error-budget error-budget-rules.yml", () => {
  it("measures the budget left against 1 - 0.999", () => {
    expect(rule("job:slo_error_budget_remaining:ratio").expr).toBe(
      "1 - (1 - job:sli_availability:ratio_rate28d) / (1 - 0.999)",
    );
    expect(rule("job:sli_availability:ratio_rate28d").expr).toContain("[28d]");
  });

  it("opens a ticket that freezes releases once the budget is spent", () => {
    const alert = rule("ErrorBudgetExhausted");
    expect(alert.expr).toBe("job:slo_error_budget_remaining:ratio <= 0");
    expect(alert.labels.severity).toBe("ticket");
    expect(alert.annotations.summary).toContain("P0 and security fixes");
  });

  it("tests half a budget left and a budget overspent", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["error-budget-rules.yml"]);
    const samples = suite.tests[0].promql_expr_test[0].exp_samples;
    expect(samples.map((s: { value: number }) => Math.round(s.value * 100) / 100)).toEqual([
      0.5, -2,
    ]);
    expect(suite.tests[0].alert_rule_test[0].exp_alerts[0].exp_labels.job).toBe("spent");
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 3 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
