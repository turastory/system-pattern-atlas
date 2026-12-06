import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/red-method/red-rules.test.yml?raw";
import rules from "@/snippets/red-method/red-rules.yml?raw";

/*
 * research/verify/red-method/run.sh runs `promtool check rules red-rules.yml` and
 * `promtool test rules red-rules.test.yml` (prom/prometheus:v3.8.0) and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/red-method/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("red-method red-rules.yml", () => {
  it("keeps the route label in every RED rule", () => {
    for (const name of [
      "route:http_requests:rate5m",
      "route:http_request_errors:ratio_rate5m",
      "route:http_request_duration_seconds:p50_5m",
      "route:http_request_duration_seconds:p99_5m",
    ])
      expect(rule(name).expr).toContain("by (job, route");
  });

  it("counts only 5xx as errors and keeps routes without errors at 0", () => {
    const expr = rule("route:http_request_errors:ratio_rate5m").expr;
    expect(expr).toContain('code=~"5.."');
    expect(expr).toContain("or");
  });

  it("alerts on the symptoms", () => {
    expect(rule("RouteErrorRatioHigh").expr).toBe("route:http_request_errors:ratio_rate5m > 0.02");
    expect(rule("RouteLatencyHigh").expr).toBe("route:http_request_duration_seconds:p99_5m > 0.3");
  });

  it("tests a diluted error ratio and a slow tail", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["red-rules.yml"]);
    expect(suite.tests[0].promql_expr_test[1].exp_samples[1].value).toBe(0.05);
    expect(suite.tests[1].promql_expr_test[0].exp_samples[0].value).toBe(0.375);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 6 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
