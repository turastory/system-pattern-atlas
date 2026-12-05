import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import rules from "@/snippets/hot-partition/prometheus-rules.yml?raw";

/*
 * research/verify/hot-partition/run.sh runs `promtool check rules` and `promtool test rules
 * prometheus-rules.test.yml` (prom/prometheus:v3.8.0) on this file and records the results.
 * redis_commands_processed_total is redis_exporter's name for INFO total_commands_processed
 * (metricMapCounters in exporter/exporter.go, oliver006/redis_exporter v1.99.0, read
 * 2026-12-05).
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/hot-partition/results.tsv");
const doc = parse(rules);
const group = doc.groups[0];
const rule = (name: string) =>
  group.rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("hot partition prometheus-rules.yml", () => {
  it("records each master's command rate from redis_exporter", () => {
    expect(rule("instance:redis_commands_processed:rate5m").expr).toBe(
      'sum by (instance) (rate(redis_commands_processed_total{job="redis-cluster"}[5m]))',
    );
  });

  it("compares the busiest master with the average", () => {
    const expr = rule("cluster:redis_commands_processed:max_over_avg").expr;
    expect(expr).toContain("max(instance:redis_commands_processed:rate5m)");
    expect(expr).toContain("/ avg(instance:redis_commands_processed:rate5m)");
  });

  it("alerts after ten minutes over twice the average", () => {
    const alert = rule("RedisHotMaster");
    expect(alert.expr).toBe("cluster:redis_commands_processed:max_over_avg > 2");
    expect(alert.for).toBe("10m");
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool\tcheck\tSUCCESS: 3 rules found");
    expect(results).toContain("promtool\ttest\tSUCCESS");
  });
});
