import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/health-check/envoy.yaml?raw";

/*
 * research/verify/health-check/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate) and builds every recorded case's config from it. This test keeps the
 * file in line with what the page says. Fields: HealthCheck in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/core/v3/health_check.proto and
 * panic threshold in .../intro/arch_overview/upstream/load_balancing/panic_threshold
 * (read 2026-12-06).
 */
const doc = parse(config);
const cluster = doc.static_resources.clusters[0];

describe("health check envoy.yaml", () => {
  it("probes the deep endpoint every second and takes a host out after 3 failures", () => {
    expect(cluster.health_checks[0]).toMatchObject({
      timeout: "0.5s",
      interval: "1s",
      unhealthy_threshold: 3,
      healthy_threshold: 2,
      http_health_check: { path: "/healthz/deep" },
    });
  });

  it("keeps Envoy's default panic threshold of 50%", () => {
    expect(cluster.common_lb_config.healthy_panic_threshold.value).toBe(50);
  });

  it("was validated by envoy v1.36.4", () => {
    const text = readFileSync(
      resolve(process.cwd(), "evidence/verify/health-check/validate.txt"),
      "utf8",
    );
    expect(text).toContain("configuration '/etc/envoy/envoy.yaml' OK");
    const results = readFileSync(
      resolve(process.cwd(), "evidence/verify/health-check/results.tsv"),
      "utf8",
    );
    expect(results.split("\n")[1]).toContain("envoyproxy/envoy:v1.36.4");
  });
});
