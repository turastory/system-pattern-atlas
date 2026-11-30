import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/timeout/envoy.yaml?raw";
import { effectivePerTryTimeoutMs, type TimeoutConfig } from "@/snippets/timeout/timeouts";

/*
 * Envoy itself loads this file in research/verify/timeout/run.sh (envoy --mode validate,
 * envoyproxy/envoy:v1.36.4). This test keeps the file in line with the TypeScript model.
 * Field names: RouteAction and RetryPolicy in
 * https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route_components.proto
 * and Cluster.connect_timeout in
 * https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/cluster.proto (read 2026-12-01).
 */

/** proto3 JSON Duration, e.g. "0.3s", in milliseconds. */
function ms(duration: unknown): number {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(duration));
  if (!match) throw new Error(`not a duration: ${String(duration)}`);
  return Math.round(Number(match[1]) * 1000);
}

interface Route {
  cluster: string;
  timeout: string;
  retry_policy: {
    retry_on: string;
    num_retries: number;
    per_try_timeout: string;
    retry_back_off: { base_interval: string; max_interval: string };
  };
}

const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const route = hcm.route_config.virtual_hosts[0].routes[0].route as Route;
const cluster = doc.static_resources.clusters[0];

const fromYaml: TimeoutConfig = {
  connectTimeoutMs: ms(cluster.connect_timeout),
  timeoutMs: ms(route.timeout),
  perTryTimeoutMs: ms(route.retry_policy.per_try_timeout),
  numRetries: route.retry_policy.num_retries,
  baseIntervalMs: ms(route.retry_policy.retry_back_off.base_interval),
  maxIntervalMs: ms(route.retry_policy.retry_back_off.max_interval),
};

describe("timeout envoy.yaml", () => {
  it("routes to the cluster that has the connect timeout", () => {
    expect(route.cluster).toBe(cluster.name);
  });

  it("matches the budget the comment and the simulation describe", () => {
    expect(fromYaml).toEqual({
      connectTimeoutMs: 250,
      timeoutMs: 800,
      perTryTimeoutMs: 300,
      numRetries: 2,
      baseIntervalMs: 25,
      maxIntervalMs: 250,
    });
  });

  it("keeps per_try_timeout below the route timeout, or Envoy ignores it", () => {
    expect(effectivePerTryTimeoutMs(fromYaml)).toBe(fromYaml.perTryTimeoutMs);
  });

  it("lets all attempts at per_try_timeout exceed the route timeout, so the budget caps them", () => {
    const attempts = fromYaml.numRetries + 1;
    expect(attempts * fromYaml.perTryTimeoutMs).toBeGreaterThan(fromYaml.timeoutMs);
  });

  it("retries the failures the TypeScript model retries", () => {
    expect(route.retry_policy.retry_on.split(",")).toEqual(["connect-failure", "reset"]);
  });

  it("keeps the backoff cap at or above the base, as Envoy requires", () => {
    expect(fromYaml.maxIntervalMs).toBeGreaterThanOrEqual(fromYaml.baseIntervalMs);
  });
});
