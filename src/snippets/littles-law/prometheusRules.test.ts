import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import rules from "@/snippets/littles-law/prometheus-rules.yml?raw";
import tests from "@/snippets/littles-law/prometheus-rules.test.yml?raw";

/*
 * research/verify/littles-law/run.sh runs `promtool check rules` and `promtool test rules
 * prometheus-rules.test.yml` (promtool 3.5.0 through mise) on this file and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/littles-law/results.tsv");
const doc = parse(rules) as { groups: { rules: { record: string; expr: string }[] }[] };
const rule = (name: string) => doc.groups[0]?.rules.find((item) => item.record === name)?.expr;

describe("littles-law prometheus-rules.yml", () => {
  it("records λ, W, λW and the gauge average over the same 5 minutes", () => {
    expect(rule("job:http_server_requests:rate5m")).toContain(
      "rate(http_server_request_duration_seconds_count[5m])",
    );
    expect(rule("job:http_server_requests_in_system:lambda_w_5m")).toBe(
      "sum by (job) (rate(http_server_request_duration_seconds_sum[5m]))",
    );
    expect(rule("job:http_server_active_requests:avg5m")).toContain(
      "avg_over_time(http_server_active_requests[5m])",
    );
    expect(rule("job:littles_law:gap_ratio5m")).toContain("abs(");
  });

  it("tests λW = λ x W against the gauge average", () => {
    const cases = (
      parse(tests) as {
        tests: { promql_expr_test: { expr: string; exp_samples: { value: number }[] }[] }[];
      }
    ).tests[0]?.promql_expr_test;
    const value = (expr: string) =>
      cases?.find((item) => item.expr === expr)?.exp_samples[0]?.value;
    const lambda = value("job:http_server_requests:rate5m") ?? 0;
    const w = value("job:http_server_request_duration_seconds:mean5m") ?? 0;
    const lw = value("job:http_server_requests_in_system:lambda_w_5m") ?? 0;
    const l = value("job:http_server_active_requests:avg5m") ?? 0;
    expect(lambda * w).toBeCloseTo(lw, 9);
    expect(value("job:littles_law:gap_ratio5m")).toBeCloseTo(Math.abs(l - lw) / l, 12);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 5 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
