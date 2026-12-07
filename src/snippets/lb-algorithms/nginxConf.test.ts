import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/lb-algorithms/nginx.conf?raw";

/**
 * Directives from the nginx documentation, read 2026-12-07:
 * https://nginx.org/en/docs/http/ngx_http_upstream_module.html (least_conn since 1.3.1,
 * random [two [method]] since 1.15.1, hash key [consistent], zone, keepalive) and
 * https://nginx.org/en/docs/http/ngx_http_proxy_module.html (proxy_pass, proxy_http_version,
 * proxy_set_header). research/verify/lb-algorithms/run.sh runs `nginx -t` on this file with
 * nginx 1.30.8 and sends the recorded load through it.
 */
const DIRECTIVES: ReadonlySet<string> = new Set([
  "events",
  "http",
  "upstream",
  "zone",
  "server",
  "keepalive",
  "least_conn",
  "random",
  "hash",
  "proxy_http_version",
  "proxy_set_header",
  "listen",
  "location",
  "proxy_pass",
]);

const statements = config
  .split("\n")
  .map((line) => line.replace(/#.*/, "").trim())
  .filter((line) => line !== "" && line !== "}")
  .map((line) => line.replace(/[;{]$/, "").replace(/\{\}$/, "").trim().split(/\s+/));

const upstream = (name: string) => {
  const start = config.indexOf(`upstream ${name} {`);
  return config.slice(start, config.indexOf("}", start));
};

describe("lb-algorithms nginx.conf", () => {
  it("uses only documented directives", () => {
    for (const [name] of statements) expect(DIRECTIVES.has(name ?? ""), name).toBe(true);
  });

  it("puts the same four servers under each method", () => {
    for (const name of ["round_robin", "least_conn", "random_two", "by_key"])
      expect(upstream(name).match(/server app-[a-d]:8080;/g), name).toHaveLength(4);
    expect(upstream("least_conn")).toContain("least_conn;");
    expect(upstream("random_two")).toContain("random two least_conn;");
    expect(upstream("by_key")).toContain("hash $arg_key consistent;");
    expect(upstream("round_robin")).not.toMatch(/least_conn|random|hash/);
  });

  it("is the file nginx -t accepted in the recorded runs", () => {
    const results = readFileSync(
      resolve(process.cwd(), "evidence/verify/lb-algorithms/results.tsv"),
      "utf8",
    );
    expect(results).toContain(
      "nginx_t\tnginx: configuration file /etc/nginx/nginx.conf test is successful",
    );
    expect(results).toContain("nginx_version\t1.30.8");
  });
});
