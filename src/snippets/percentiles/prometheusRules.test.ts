import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import rules from "@/snippets/percentiles/prometheus-rules.yml?raw";
import tests from "@/snippets/percentiles/prometheus-rules.test.yml?raw";

/*
 * research/verify/percentiles/run.sh runs `promtool check rules` and `promtool test rules
 * prometheus-rules.test.yml` (prom/prometheus:v3.8.0) on this file and records the results.
 * The metric is OpenTelemetry's http.server.request.duration in seconds, which Prometheus stores
 * as a *_seconds histogram.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/percentiles/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find((item: { record?: string }) => item.record === name);

describe("percentiles prometheus-rules.yml", () => {
  it("records each instance's p99 from its own buckets", () => {
    const expr = rule("instance:http_server_request_duration_seconds:p99_5m").expr;
    expect(expr).toContain("histogram_quantile(0.99");
    expect(expr).toContain("sum by (job, instance, le)");
  });

  it("records the service p99 by adding every instance's buckets first", () => {
    const expr = rule("job:http_server_request_duration_seconds:p99_5m").expr;
    expect(expr).toContain("histogram_quantile(0.99, sum by (job, le)");
    expect(expr).not.toContain("avg");
  });

  it("tests that the average of instance p99s is not the service p99", () => {
    const cases = parse(tests).tests[0].promql_expr_test as {
      expr: string;
      exp_samples: { value: number }[];
    }[];
    const value = (expr: string) => cases.find((item) => item.expr === expr)?.exp_samples[0]?.value;
    const merged = value("job:http_server_request_duration_seconds:p99_5m");
    const averaged = value("avg by (job) (instance:http_server_request_duration_seconds:p99_5m)");
    expect(merged).toBeCloseTo(0.6875);
    expect(averaged).toBeCloseTo(0.2224625);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 2 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
