import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/api-gateway/gateway.yaml?raw";

/*
 * research/verify/api-gateway/run.sh loads this file into envoyproxy/envoy:v1.36.4
 * (envoy --mode validate) as the gateway and records every run through it. This test keeps the
 * file in line with what the page says. Fields from the Envoy v1.36.4 docs, read 2026-12-07:
 * jwt_authn (providers, local_jwks, claim_to_headers, rules with requires;
 * configuration/http/http_filters/jwt_authn_filter) and local_ratelimit (token_bucket,
 * filter_enabled, filter_enforced, descriptors; configuration/http/http_filters/
 * local_rate_limit_filter).
 */
const doc = parse(config);
const hcm = doc.static_resources.listeners[0].filter_chains[0].filters[0].typed_config;
const filters: { name: string; typed_config: Record<string, unknown> }[] = hcm.http_filters;
const filter = (name: string) => filters.find((item) => item.name === name)?.typed_config;

const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/api-gateway/results.tsv"),
  "utf8",
);

describe("api-gateway gateway.yaml", () => {
  it("routes three path prefixes to three services from one listener", () => {
    const routes = hcm.route_config.virtual_hosts[0].routes;
    expect(
      routes
        .filter((route: { route?: unknown }) => route.route)
        .map((route: { match: { prefix: string }; route: { cluster: string } }) => [
          route.match.prefix,
          route.route.cluster,
        ]),
    ).toEqual([
      ["/orders/", "orders"],
      ["/users/", "users"],
      ["/home/", "home"],
    ]);
  });

  it("checks the JWT before the rate limit and the router", () => {
    expect(filters.map((item) => item.name)).toEqual([
      "envoy.filters.http.jwt_authn",
      "envoy.filters.http.local_ratelimit",
      "envoy.filters.http.router",
    ]);
    const jwt = filter("envoy.filters.http.jwt_authn") as {
      providers: Record<string, { claim_to_headers: unknown[]; audiences: string[] }>;
      rules: { requires?: unknown }[];
    };
    expect(jwt.providers.shop?.claim_to_headers).toEqual([
      { header_name: "x-user-id", claim_name: "sub" },
    ]);
    expect(jwt.rules.at(-1)?.requires).toEqual({ provider_name: "shop" });
  });

  it("limits each user to bursts of 20 and 10 requests a second, enforced", () => {
    const rl = filter("envoy.filters.http.local_ratelimit") as {
      descriptors: { entries: { key: string }[]; token_bucket: unknown }[];
      filter_enforced: { default_value: { numerator: number } };
    };
    expect(rl.descriptors[0]).toEqual({
      entries: [{ key: "user" }],
      token_bucket: { max_tokens: 20, tokens_per_fill: 10, fill_interval: "1s" },
    });
    expect(rl.filter_enforced.default_value.numerator).toBe(100);
  });

  it("is the file envoy --mode validate accepted in the recorded runs", () => {
    expect(results).toContain("envoy_validate\tconfiguration '/etc/envoy/envoy.yaml' OK");
    expect(results).toContain("envoy_version\t1.36.4");
    const sha = createHash("sha256").update(config).digest("hex");
    expect(results).toContain(`conf_sha256\t${sha}`);
  });
});
