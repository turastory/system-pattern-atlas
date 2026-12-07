import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/l4-l7-load-balancer/envoy.yaml?raw";

/*
 * research/verify/l4-l7-load-balancer/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate) and runs every recorded case through it. This test keeps the file in
 * line with what the page says. Fields from the Envoy v1.36.4 docs, read 2026-12-07:
 * tcp_proxy (configuration/listeners/network_filters/tcp_proxy_filter), retry_on 5xx
 * (configuration/http/http_filters/router_filter), use_remote_address and x-forwarded-for
 * (configuration/http/http_conn_man/headers), upstream_proxy_protocol
 * (api-v3/extensions/transport_sockets/proxy_protocol/v3/upstream_proxy_protocol.proto).
 */
const doc = parse(config);
const listeners = doc.static_resources.listeners;
const clusters = doc.static_resources.clusters;
const filterOf = (name: string) =>
  listeners.find((listener: { name: string }) => listener.name === name).filter_chains[0]
    .filters[0];

describe("l4-l7 envoy.yaml", () => {
  it("puts the same cluster behind a tcp_proxy and an HTTP connection manager", () => {
    expect(filterOf("l4").name).toBe("envoy.filters.network.tcp_proxy");
    expect(filterOf("l4").typed_config.cluster).toBe("app");
    expect(filterOf("l7").name).toBe("envoy.filters.network.http_connection_manager");
    const routes = filterOf("l7").typed_config.route_config.virtual_hosts[0].routes;
    expect(routes.map((route: { route: { cluster: string } }) => route.route.cluster)).toEqual([
      "app",
      "app",
    ]);
  });

  it("retries a 5xx twice on /api/ only, never on a host already tried", () => {
    const [api, rest] = filterOf("l7").typed_config.route_config.virtual_hosts[0].routes;
    expect(api.match.prefix).toBe("/api/");
    expect(api.route.retry_policy).toMatchObject({ retry_on: "5xx", num_retries: 2 });
    expect(api.route.retry_policy.retry_host_predicate[0].name).toBe(
      "envoy.retry_host_predicates.previous_hosts",
    );
    expect(rest.route.retry_policy).toBeUndefined();
  });

  it("appends the client address to x-forwarded-for at L7", () => {
    expect(filterOf("l7").typed_config.use_remote_address).toBe(true);
  });

  it("sends a PROXY v1 header on the second L4 listener's upstream connections", () => {
    const pp = clusters.find((cluster: { name: string }) => cluster.name === "app_proxy_protocol");
    expect(pp.transport_socket.name).toBe("envoy.transport_sockets.upstream_proxy_protocol");
    expect(pp.transport_socket.typed_config.config.version).toBe("V1");
    expect(filterOf("l4_proxy_protocol").typed_config.cluster).toBe("app_proxy_protocol");
  });

  it("was validated by envoy v1.36.4", () => {
    const evidence = resolve(process.cwd(), "evidence/verify/l4-l7-load-balancer");
    expect(readFileSync(resolve(evidence, "validate.txt"), "utf8")).toContain(
      "configuration '/etc/envoy/envoy.yaml' OK",
    );
    expect(readFileSync(resolve(evidence, "results.tsv"), "utf8")).toContain(
      "envoy_image\tenvoyproxy/envoy:v1.36.4",
    );
  });
});
