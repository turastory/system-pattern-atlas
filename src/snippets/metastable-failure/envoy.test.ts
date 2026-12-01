import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/metastable-failure/envoy.yaml?raw";
import { RETRY_PARAMS } from "@/entities/pattern/catalog/metastable-failure/simulation";
import { ENVOY_RETRY_BUDGET_DEFAULTS } from "@/snippets/metastable-failure/overload";

/*
 * Envoy itself loads this file in research/verify/metastable-failure/run.sh (envoy --mode
 * validate, envoyproxy/envoy:v1.36.4). This test keeps the file in line with the TypeScript
 * example and the simulation. Field names: RetryPolicy in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/route/v3/route_components.proto and
 * RetryBudget in
 * https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/cluster/v3/circuit_breaker.proto
 * (read 2026-12-01).
 */

function ms(duration: unknown): number {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(duration));
  if (!match) throw new Error(`not a duration: ${String(duration)}`);
  return Math.round(Number(match[1]) * 1000);
}

const doc = parse(config);
const route =
  doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config.route_config
    .virtual_hosts[0].routes[0].route;
const budget = doc.static_resources.clusters[0].circuit_breakers.thresholds[0].retry_budget;

describe("metastable failure envoy.yaml", () => {
  it("retries like the simulation's retry case", () => {
    expect(ms(route.retry_policy.per_try_timeout)).toBe(RETRY_PARAMS.perTryTimeoutMs);
    expect(route.retry_policy.num_retries).toBe(RETRY_PARAMS.numRetries);
    expect(ms(route.timeout)).toBe(RETRY_PARAMS.perTryTimeoutMs * (RETRY_PARAMS.numRetries + 1));
  });

  it("sets the retry budget the TypeScript example uses", () => {
    expect({
      budgetPercent: budget.budget_percent.value,
      minRetryConcurrency: budget.min_retry_concurrency,
    }).toEqual(ENVOY_RETRY_BUDGET_DEFAULTS);
  });
});
