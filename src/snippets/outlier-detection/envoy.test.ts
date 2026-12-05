import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/outlier-detection/envoy.yaml?raw";

/*
 * research/verify/outlier-detection/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate) and builds every recorded case's config from it. This test keeps the
 * file in line with what the page says. Fields: OutlierDetection in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/cluster/v3/outlier_detection.proto
 * (read 2026-12-06).
 */
const doc = parse(config);
const cluster = doc.static_resources.clusters[0];

describe("outlier detection envoy.yaml", () => {
  it("balances over five hosts with an active health check", () => {
    expect(cluster.load_assignment.endpoints[0].lb_endpoints).toHaveLength(5);
    expect(cluster.health_checks[0]).toMatchObject({
      interval: "1s",
      http_health_check: { path: "/healthz" },
    });
  });

  it("ejects after 5 errors in a row, at most one of five hosts", () => {
    expect(cluster.outlier_detection).toMatchObject({
      consecutive_5xx: 5,
      interval: "1s",
      base_ejection_time: "2s",
      max_ejection_time: "30s",
      max_ejection_percent: 20,
    });
  });

  it("turns failure percentage on and keeps passing health checks from unejecting", () => {
    expect(cluster.outlier_detection).toMatchObject({
      failure_percentage_threshold: 20,
      enforcing_failure_percentage: 100,
      failure_percentage_request_volume: 8,
      successful_active_health_check_uneject_host: false,
    });
  });

  it("was validated by envoy v1.36.4", () => {
    const text = readFileSync(
      resolve(process.cwd(), "evidence/verify/outlier-detection/validate.txt"),
      "utf8",
    );
    expect(text).toContain("configuration '/etc/envoy/envoy.yaml' OK");
    const results = readFileSync(
      resolve(process.cwd(), "evidence/verify/outlier-detection/results.tsv"),
      "utf8",
    );
    expect(results.split("\n")[1]).toContain("envoyproxy/envoy:v1.36.4");
  });
});
