import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import rules from "@/snippets/tail-latency-amplification/prometheus-rules.yml?raw";

/*
 * research/verify/tail-latency-amplification/run.sh runs `promtool check rules` and
 * `promtool test rules prometheus-rules.test.yml` (prom/prometheus:v3.8.0) on this file and
 * records the results. Metric names: OpenTelemetry semantic conventions for HTTP,
 * http.server.request.duration and http.client.request.duration in seconds, which Prometheus
 * stores as *_seconds histograms.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/tail-latency-amplification/results.tsv");
const doc = parse(rules);
const group = doc.groups[0];
const rule = (name: string) =>
  group.rules.find(
    (item: { record?: string; alert?: string }) => (item.record ?? item.alert) === name,
  );

describe("tail latency prometheus-rules.yml", () => {
  it("records backend p99 and frontend p50 and p99 from histograms", () => {
    expect(rule("backend:http_client_request_duration_seconds:p99_5m").expr).toContain(
      "histogram_quantile(0.99",
    );
    expect(rule("frontend:http_server_request_duration_seconds:p50_5m").expr).toContain(
      "histogram_quantile(0.50",
    );
    expect(rule("frontend:http_server_request_duration_seconds:p99_5m").expr).toContain(
      "http_server_request_duration_seconds_bucket",
    );
  });

  it("alerts when the median user request is slower than the backends' p99", () => {
    const alert = rule("BackendTailIsFrontendMedian");
    expect(alert.expr).toContain("frontend:http_server_request_duration_seconds:p50_5m");
    expect(alert.expr).toContain("> backend:http_client_request_duration_seconds:p99_5m");
    expect(alert.for).toBe("10m");
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 4 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
