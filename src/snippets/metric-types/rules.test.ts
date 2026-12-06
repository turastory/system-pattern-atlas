import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import rules from "@/snippets/metric-types/rules.yml?raw";
import tests from "@/snippets/metric-types/rules.test.yml?raw";

/*
 * research/verify/metric-types/run.sh runs `promtool check rules rules.yml` and
 * `promtool test rules rules.test.yml` (prom/prometheus:v3.8.0) and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/metric-types/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("metric-types rules.yml", () => {
  it("reads the counter with rate and the histogram summed by le", () => {
    expect(rule("job:demo_requests:rate5m").expr).toBe(
      "sum by (job) (rate(demo_requests_total[5m]))",
    );
    for (const name of [
      "job:demo_request_duration_seconds:p90_5m",
      "job:demo_request_duration_seconds:p99_5m",
    ])
      expect(rule(name).expr).toContain(
        "sum by (job, le) (rate(demo_request_duration_seconds_bucket[5m]))",
      );
  });

  it("never averages summary quantiles", () => {
    expect(rules).not.toMatch(/avg\([^)]*quantile=/);
  });

  it("tests a counter reset and a two-instance quantile", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["rules.yml"]);
    expect(suite.tests[0].input_series[0].values).toBe("0+60x5 60+60x4");
    expect(suite.tests[1].promql_expr_test[0].exp_samples[0].value).toBe(0.375);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 4 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
