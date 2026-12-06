import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/use-method/use-rules.test.yml?raw";
import rules from "@/snippets/use-method/use-rules.yml?raw";

/*
 * research/verify/use-method/run.sh runs `promtool check rules use-rules.yml` and
 * `promtool test rules use-rules.test.yml` (prom/prometheus:v3.8.0) and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/use-method/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("use-method use-rules.yml", () => {
  it("reads utilization against the quota and throttling as saturation", () => {
    expect(rule("container:cpu_utilisation:ratio_rate5m").expr).toContain(
      "container_spec_cpu_quota",
    );
    expect(rule("container:cpu_cfs_throttled_periods:ratio_rate5m").expr).toContain(
      "container_cpu_cfs_throttled_periods_total",
    );
    expect(rule("instance:node_pressure_cpu_waiting:rate5m").expr).toBe(
      "rate(node_pressure_cpu_waiting_seconds_total[5m])",
    );
    expect(rule("container:oom_events:increase5m").expr).toContain("container_oom_events_total");
  });

  it("alerts on throttling, not on utilization", () => {
    expect(rule("ContainerCPUThrottled").expr).toBe(
      "container:cpu_cfs_throttled_periods:ratio_rate5m > 0.25",
    );
  });

  it("tests a container at 64% utilization throttled in 40% of periods", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["use-rules.yml"]);
    expect(suite.tests[0].promql_expr_test[0].exp_samples[0].value).toBe(0.64);
    expect(suite.tests[0].promql_expr_test[1].exp_samples[0].value).toBe(0.4);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 6 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
