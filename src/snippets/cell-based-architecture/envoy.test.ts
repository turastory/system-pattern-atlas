import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/cell-based-architecture/envoy.yaml?raw";

/*
 * research/verify/cell-based-architecture/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate) and builds every recorded case's config from it. This test keeps the
 * file in line with what the page says. Fields: RouteConfiguration, HeaderMatcher and RetryPolicy
 * in https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/route/v3/route_components.proto
 * (read 2026-12-06).
 */
const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const vhost = hcm.route_config.virtual_hosts[0];

describe("cell router envoy.yaml", () => {
  it("routes each tenant to one of three cells by the x-tenant header", () => {
    const routes = vhost.routes.map(
      (route: {
        match: { headers: { name: string; string_match: { safe_regex: { regex: string } } }[] };
        route: { cluster: string };
      }) => [
        route.match.headers[0]?.name,
        route.match.headers[0]?.string_match.safe_regex.regex,
        route.route.cluster,
      ],
    );
    expect(routes).toEqual([
      ["x-tenant", "t0[1-4]", "cell-1"],
      ["x-tenant", "t0[5-8]", "cell-2"],
      ["x-tenant", "t09|t1[0-2]", "cell-3"],
    ]);
    for (let n = 1; n <= 12; n++) {
      const tenant = `t${String(n).padStart(2, "0")}`;
      const matching = routes.filter(([, regex]: [string, string]) =>
        new RegExp(`^(?:${regex})$`).test(tenant),
      );
      expect(matching, tenant).toHaveLength(1);
    }
  });

  it("gives every cell its own cluster of two hosts", () => {
    const clusters = doc.static_resources.clusters;
    expect(clusters.map((c: { name: string }) => c.name)).toEqual(["cell-1", "cell-2", "cell-3"]);
    for (const c of clusters) expect(c.load_assignment.endpoints[0].lb_endpoints).toHaveLength(2);
  });

  it("retries twice on other hosts of the same cluster", () => {
    expect(vhost.retry_policy).toMatchObject({
      retry_on: "reset,connect-failure,5xx",
      num_retries: 2,
      host_selection_retry_max_attempts: 3,
    });
    expect(vhost.retry_policy.retry_host_predicate[0].name).toBe(
      "envoy.retry_host_predicates.previous_hosts",
    );
  });

  it("was validated by envoy v1.36.4", () => {
    const text = readFileSync(
      resolve(process.cwd(), "evidence/verify/cell-based-architecture/validate.txt"),
      "utf8",
    );
    expect(text).toContain("configuration '/etc/envoy/envoy.yaml' OK");
    const results = readFileSync(
      resolve(process.cwd(), "evidence/verify/cell-based-architecture/results.tsv"),
      "utf8",
    );
    expect(results.split("\n")[1]).toContain("envoyproxy/envoy:v1.36.4");
  });
});
