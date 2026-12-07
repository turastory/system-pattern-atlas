import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/sli-slo/slo-rules.test.yml?raw";
import rules from "@/snippets/sli-slo/slo-rules.yml?raw";

/*
 * research/verify/sli-slo/run.sh runs `promtool check rules slo-rules.yml` and
 * `promtool test rules slo-rules.test.yml` (prom/prometheus:v3.8.0) and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/sli-slo/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("sli-slo slo-rules.yml", () => {
  it("counts 5xx as the only bad availability events", () => {
    expect(rule("job:sli_availability:ratio_rate5m").expr).toContain('code!~"5.."');
    expect(rule("job:sli_availability:ratio_rate28d").expr).toContain("[28d]");
  });

  it("reads the latency SLI from the bucket at exactly 100 ms", () => {
    expect(rule("job:sli_latency:ratio_rate5m").expr).toContain('le="0.1"');
    expect(rule("job:sli_latency:ratio_rate28d").expr).toContain('le="0.1"');
  });

  it("opens a ticket when 28-day availability misses 99.9%", () => {
    expect(rule("AvailabilitySLOMissed").expr).toBe("job:sli_availability:ratio_rate28d < 0.999");
    expect(rule("AvailabilitySLOMissed").labels.severity).toBe("ticket");
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["slo-rules.yml"]);
    expect(suite.tests[0].promql_expr_test[0].exp_samples[0].value).toBe(0.99);
    expect(suite.tests[1].alert_rule_test[0].exp_alerts[0].exp_labels.job).toBe("misses");
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 5 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
