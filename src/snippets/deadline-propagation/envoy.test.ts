import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/deadline-propagation/envoy.yaml?raw";

/*
 * Envoy itself loads this file in research/verify/deadline-propagation/run.sh
 * (envoy --mode validate, envoyproxy/envoy:v1.36.4). This test pins the parts the guide and
 * the Go example rely on. Field names: Router.respect_expected_rq_timeout in
 * https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/filters/http/router/v3/router.proto
 * and RouteAction.MaxStreamDuration in
 * https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route_components.proto
 * (v1.36.4 sources read 2026-12-01).
 */

interface Route {
  match: { prefix: string; grpc?: object };
  route: {
    cluster: string;
    timeout?: string;
    max_stream_duration?: { grpc_timeout_header_max: string; grpc_timeout_header_offset: string };
  };
}

const doc = parse(config);
const listeners = Object.fromEntries(
  (doc.static_resources.listeners as { name: string; filter_chains: unknown[] }[]).map((l) => [
    l.name,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (l.filter_chains[0] as any).filters[0].typed_config,
  ]),
);
const clusters = (doc.static_resources.clusters as { name: string }[]).map((c) => c.name);

function routes(listener: string): Route[] {
  return listeners[listener].route_config.virtual_hosts[0].routes as Route[];
}

function router(listener: string) {
  return listeners[listener].http_filters.find(
    (f: { name: string }) => f.name === "envoy.filters.http.router",
  ).typed_config;
}

describe("deadline propagation envoy.yaml", () => {
  it("lets the ingress take the caller's time left from x-envoy-expected-rq-timeout-ms", () => {
    expect(router("ingress").respect_expected_rq_timeout).toBe(true);
    expect(routes("ingress")[0]?.route.timeout).toBe("2s");
  });

  it("keeps Envoy's x-envoy-* headers on, or the expected timeout header is not written", () => {
    expect(router("ingress").suppress_envoy_headers).toBeUndefined();
    expect(router("egress").suppress_envoy_headers).toBeUndefined();
  });

  it("treats its callers as internal, or Envoy strips the timeout headers (none by default since v1.33)", () => {
    // With use_remote_address on, a request that already has x-forwarded-for is external
    // (source/common/http/conn_manager_utility.cc, v1.36.4). The caller's egress Envoy appends
    // one, so the ingress reads it instead.
    expect(listeners.ingress.use_remote_address).toBe(false);
    expect(listeners.ingress.internal_address_config.cidr_ranges).toEqual([
      { address_prefix: "10.0.0.0", prefix_len: 8 },
    ]);
    expect(listeners.egress.use_remote_address).toBe(true);
    expect(listeners.egress.internal_address_config.cidr_ranges).toEqual([
      { address_prefix: "127.0.0.1", prefix_len: 32 },
    ]);
  });

  it("caps and offsets grpc-timeout on gRPC calls to C", () => {
    const grpc = routes("egress")[0]!;
    expect(grpc.match.grpc).toEqual({});
    expect(grpc.route.max_stream_duration).toEqual({
      grpc_timeout_header_max: "1s",
      grpc_timeout_header_offset: "0.02s",
    });
  });

  it("falls back to a 1s route timeout for plain HTTP calls to C", () => {
    const http = routes("egress")[1]!;
    expect(http.match.grpc).toBeUndefined();
    expect(http.route.timeout).toBe("1s");
  });

  it("routes only to clusters it defines", () => {
    for (const listener of ["ingress", "egress"]) {
      for (const route of routes(listener)) expect(clusters).toContain(route.route.cluster);
    }
  });
});
