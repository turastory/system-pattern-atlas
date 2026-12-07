import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/service-mesh/sidecar.yaml?raw";

/*
 * research/verify/service-mesh/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate) as the sidecar of both lab services and records every run through it.
 * This test keeps the file in line with what the page says. Fields from the Envoy v1.36.4 docs,
 * read 2026-12-07: route timeout and retry_policy (retry_on 5xx, num_retries, per_try_timeout;
 * configuration/http/http_filters/router_filter), DownstreamTlsContext require_client_certificate
 * and UpstreamTlsContext (api-v3/extensions/transport_sockets/tls/v3/tls.proto),
 * forward_client_cert_details and set_current_client_cert_details (http_conn_man/headers).
 */
const doc = parse(config);
const listeners = doc.static_resources.listeners;
const clusters = doc.static_resources.clusters;
const listener = (name: string) => listeners.find((item: { name: string }) => item.name === name);
const cluster = (name: string) => clusters.find((item: { name: string }) => item.name === name);

const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/service-mesh/results.tsv"),
  "utf8",
);

describe("service-mesh sidecar.yaml", () => {
  it("takes the app's plain HTTP on localhost and adds a timeout and retries", () => {
    const outbound = listener("outbound_back");
    expect(outbound.address.socket_address).toEqual({ address: "127.0.0.1", port_value: 15001 });
    const route =
      outbound.filter_chains[0].filters[0].typed_config.route_config.virtual_hosts[0].routes[0]
        .route;
    expect(route).toMatchObject({
      cluster: "back",
      timeout: "1s",
      retry_policy: { retry_on: "5xx,connect-failure", num_retries: 2, per_try_timeout: "0.3s" },
    });
  });

  it("calls the back sidecar over TLS with its own certificate and checks back's identity", () => {
    const back = cluster("back");
    const tls = back.transport_socket.typed_config;
    expect(tls["@type"]).toContain("UpstreamTlsContext");
    expect(tls.common_tls_context.tls_certificates).toHaveLength(1);
    expect(tls.common_tls_context.validation_context.match_typed_subject_alt_names).toEqual([
      { san_type: "URI", matcher: { exact: "spiffe://mesh.local/back" } },
    ]);
  });

  it("accepts only callers with a certificate on the inbound listener", () => {
    const inbound = listener("inbound");
    const tls = inbound.filter_chains[0].transport_socket.typed_config;
    expect(tls.require_client_certificate).toBe(true);
    const hcm = inbound.filter_chains[0].filters[0].typed_config;
    expect(hcm.forward_client_cert_details).toBe("SANITIZE_SET");
    expect(
      cluster("local_app").load_assignment.endpoints[0].lb_endpoints[0].endpoint.address,
    ).toEqual({ socket_address: { address: "127.0.0.1", port_value: 8080 } });
  });

  it("is the file envoy --mode validate accepted in the recorded runs", () => {
    expect(results).toContain("envoy_validate\tconfiguration '/etc/envoy/envoy.yaml' OK");
    expect(results).toContain("envoy_version\t1.36.4");
    const sha = createHash("sha256").update(config).digest("hex");
    expect(results).toContain(`conf_sha256\t${sha}`);
  });
});
