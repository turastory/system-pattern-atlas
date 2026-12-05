import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/gray-failure/envoy.yaml?raw";

/*
 * research/verify/gray-failure/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate), then runs it in front of three hosts, one of which answers /healthz
 * with 200 and every /checkout with 503. This test keeps the file in line with what the run and
 * the page say. Field names: HealthCheck and OutlierDetection in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/cluster/v3/outlier_detection.proto
 * and .../config/core/v3/health_check.proto (read 2026-12-05).
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/gray-failure/results.txt");

const doc = parse(config);
const cluster = doc.static_resources.clusters[0];

describe("gray failure envoy.yaml", () => {
  it("probes /healthz: the path a gray-failing host still answers", () => {
    expect(cluster.health_checks[0].http_health_check.path).toBe("/healthz");
    expect(cluster.health_checks[0].unhealthy_threshold).toBe(3);
  });

  it("ejects after 3 consecutive 5xx and keeps a passing /healthz from undoing it", () => {
    expect(cluster.outlier_detection).toMatchObject({
      consecutive_5xx: 3,
      base_ejection_time: "30s",
      max_ejection_percent: 50,
      successful_active_health_check_uneject_host: false,
    });
    expect(cluster.load_assignment.endpoints[0].lb_endpoints).toHaveLength(3);
  });
});

describe("the recorded Envoy run", () => {
  const text = readFileSync(RESULTS, "utf8");
  const summary = (key: string) => Number(new RegExp(`${key}=(\\d+)/`).exec(text)?.[1]);

  it("was validated by envoy v1.36.4 and passed", () => {
    expect(text).toContain("image=envoyproxy/envoy:v1.36.4");
    expect(text).toContain("configuration '/etc/envoy/envoy.yaml' OK");
    expect(text).toContain("result=pass");
  });

  it("kept checkout-b healthy under the /healthz check while it failed requests", () => {
    expect(summary("health_only_b_failed")).toBeGreaterThanOrEqual(9);
    const after = text.split("\n").find((line) => line.startsWith("after:")) ?? "";
    expect(after).not.toContain("failed");
  });

  it("sent most requests to checkout-b under LEAST_REQUEST", () => {
    expect(summary("least_request_b_failed")).toBeGreaterThan(30);
  });

  it("kept checkout-b out only with uneject on a passing health check turned off", () => {
    expect(text).toMatch(/mode=outlier pause=3s flags: .*failed_outlier_check/);
    expect(summary("outlier_second_b_failed")).toBe(0);
    expect(summary("uneject_default_second_b_failed")).toBeGreaterThan(0);
  });
});
