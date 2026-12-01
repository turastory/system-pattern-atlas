import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/cascading-failure/envoy.yaml?raw";
import { PROTECTED_PARAMS } from "@/entities/pattern/catalog/cascading-failure/simulation";

/*
 * Envoy itself loads this file in research/verify/cascading-failure/run.sh (envoy --mode
 * validate, envoyproxy/envoy:v1.36.4). This test keeps the file in line with the simulation.
 * Field names: RouteAction and RetryPolicy in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/route/v3/route_components.proto,
 * HealthCheck in https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/core/v3/health_check.proto,
 * CommonLbConfig in https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/cluster/v3/cluster.proto,
 * CircuitBreakers in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/cluster/v3/circuit_breaker.proto
 * (read 2026-12-01).
 */

/** proto3 JSON Duration, e.g. "0.5s", in milliseconds. */
function ms(duration: unknown): number {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(duration));
  if (!match) throw new Error(`not a duration: ${String(duration)}`);
  return Math.round(Number(match[1]) * 1000);
}

const doc = parse(config);
const route =
  doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config.route_config
    .virtual_hosts[0].routes[0].route;
const cluster = doc.static_resources.clusters[0];

describe("cascading failure envoy.yaml", () => {
  it("matches the simulation's per-try timeout and retries", () => {
    expect(ms(route.retry_policy.per_try_timeout)).toBe(PROTECTED_PARAMS.perTryTimeoutMs);
    expect(route.retry_policy.num_retries).toBe(PROTECTED_PARAMS.numRetries);
    // The route timeout covers every attempt, so it must leave room for all of them.
    expect(ms(route.timeout)).toBe(
      PROTECTED_PARAMS.perTryTimeoutMs * (PROTECTED_PARAMS.numRetries + 1),
    );
  });

  it("matches the simulation's health checks", () => {
    const check = cluster.health_checks[0];
    expect({
      timeoutMs: ms(check.timeout),
      intervalMs: ms(check.interval),
      unhealthyThreshold: check.unhealthy_threshold,
      healthyThreshold: check.healthy_threshold,
    }).toEqual(PROTECTED_PARAMS.healthCheck);
  });

  it("matches the simulation's panic threshold and max_requests", () => {
    expect(cluster.common_lb_config.healthy_panic_threshold.value).toBe(
      PROTECTED_PARAMS.healthyPanicThreshold,
    );
    expect(cluster.circuit_breakers.thresholds[0].max_requests).toBe(PROTECTED_PARAMS.maxRequests);
  });

  it("has one endpoint per simulated replica", () => {
    expect(cluster.load_assignment.endpoints[0].lb_endpoints).toHaveLength(
      PROTECTED_PARAMS.replicas,
    );
  });
});
