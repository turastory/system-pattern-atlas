import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/hedged-requests/envoy.yaml?raw";

/*
 * research/verify/hedged-requests/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate), then runs it in front of two replicas that each answer after 0.5 s,
 * once as published and once with hedge_on_per_try_timeout: false. This test keeps the file in
 * line with what the run and the page say. Field names: RouteAction, RetryPolicy and HedgePolicy
 * in https://github.com/envoyproxy/envoy/blob/v1.36.4/api/envoy/config/route/v3/route_components.proto
 * (read 2026-12-03).
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/hedged-requests/results.txt");

const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const route = hcm.route_config.virtual_hosts[0].routes[0].route;
const cluster = doc.static_resources.clusters[0];

describe("hedged requests envoy.yaml", () => {
  it("sets the hedge policy on the route action", () => {
    expect(route.hedge_policy).toEqual({ hedge_on_per_try_timeout: true });
  });

  it("has the retry policy hedging needs: an error to retry and a maximum number of retries", () => {
    expect(route.retry_policy.retry_on).toBe("5xx");
    expect(route.retry_policy.num_retries).toBe(1);
    expect(route.retry_policy.per_try_timeout).toBe("0.3s");
  });

  it("sends the hedge to a host not tried yet", () => {
    expect(route.retry_policy.retry_host_predicate[0].name).toBe(
      "envoy.retry_host_predicates.previous_hosts",
    );
    expect(cluster.load_assignment.endpoints[0].lb_endpoints).toHaveLength(2);
  });
});

describe("the recorded Envoy run", () => {
  const text = readFileSync(RESULTS, "utf8");
  const requests = (mode: string) =>
    text
      .split("\n")
      .filter((line) => line.startsWith(`mode=${mode} request=`))
      .map((line) => ({
        seconds: Number(/seconds=([\d.]+)/.exec(line)?.[1]),
        status: Number(/status=(\d+)/.exec(line)?.[1]),
      }));

  it("was validated by envoy v1.36.4", () => {
    expect(text).toContain("image=envoyproxy/envoy:v1.36.4");
    expect(text).toContain("configuration '/etc/envoy/envoy.yaml' OK");
    expect(text).toContain("result=pass");
  });

  it("answered from the first attempt at about 0.5 s with the hedge on", () => {
    const on = requests("hedge-on");
    expect(on).toHaveLength(4);
    for (const request of on) {
      expect(request.status).toBe(200);
      expect(request.seconds).toBeGreaterThan(0.45);
      expect(request.seconds).toBeLessThan(0.7);
    }
  });

  it("returned 504 after two cut attempts with the hedge off", () => {
    const off = requests("hedge-off");
    expect(off).toHaveLength(4);
    for (const request of off) {
      expect(request.status).toBe(504);
      expect(request.seconds).toBeGreaterThan(0.55);
    }
  });
});
