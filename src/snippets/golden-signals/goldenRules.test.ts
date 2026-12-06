import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { THRESHOLDS } from "@/snippets/golden-signals/goldenSignals";
import tests from "@/snippets/golden-signals/golden-rules.test.yml?raw";
import rules from "@/snippets/golden-signals/golden-rules.yml?raw";

/*
 * research/verify/golden-signals/run.sh runs `promtool check rules golden-rules.yml` and
 * `promtool test rules golden-rules.test.yml` (prom/prometheus:v3.8.0) and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/golden-signals/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("golden-signals golden-rules.yml", () => {
  it("keeps the latency of successful and failed requests apart", () => {
    expect(rule("job:http_request_duration_seconds:p99_ok_rate1m").expr).toContain('outcome="ok"');
    expect(rule("job:http_request_duration_seconds:p99_error_rate1m").expr).toContain(
      'outcome="error"',
    );
  });

  it("alerts at the thresholds goldenSignals.ts uses", () => {
    expect(rule("LatencyHigh").expr).toBe(
      `job:http_request_duration_seconds:p99_ok_rate1m > ${THRESHOLDS.latencyOk}`,
    );
    expect(rule("ErrorRatioHigh").expr).toBe(
      `job:http_request_errors:ratio_rate1m > ${THRESHOLDS.errorRatio}`,
    );
    expect(rule("TrafficHigh").expr).toBe(`job:http_requests:rate1m > ${THRESHOLDS.traffic}`);
    expect(rule("SaturationHigh").expr).toBe(
      `job:worker_pool:utilization_rate1m > ${THRESHOLDS.saturation}`,
    );
  });

  it("pages on symptoms and opens tickets on traffic and saturation", () => {
    expect(rule("LatencyHigh").labels.severity).toBe("page");
    expect(rule("ErrorRatioHigh").labels.severity).toBe("page");
    expect(rule("TrafficHigh").labels.severity).toBe("ticket");
    expect(rule("SaturationHigh").labels.severity).toBe("ticket");
  });

  it("tests fast failures and a saturated pool", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["golden-rules.yml"]);
    expect(suite.tests[0].promql_expr_test[1].exp_samples[0].value).toBe(0.4);
    expect(suite.tests[0].alert_rule_test[1]).toEqual({
      eval_time: "9m",
      alertname: "LatencyHigh",
      exp_alerts: [],
    });
    expect(suite.tests[1].promql_expr_test[0].exp_samples[0].value).toBe(0.9);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 9 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
