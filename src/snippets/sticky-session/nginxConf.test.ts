import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/sticky-session/nginx.conf?raw";

/**
 * Directives from the nginx documentation, read 2026-12-07:
 * https://nginx.org/en/docs/http/ngx_http_upstream_module.html (zone, server with route=,
 * sticky cookie, open source since 1.29.6; ip_hash) and
 * https://nginx.org/en/docs/http/ngx_http_realip_module.html (set_real_ip_from, real_ip_header),
 * https://nginx.org/en/docs/http/ngx_http_proxy_module.html (proxy_pass).
 * research/verify/sticky-session/run.sh runs `nginx -t` on this file with nginx 1.30.8 and sends
 * the recorded users through it.
 */
const DIRECTIVES: ReadonlySet<string> = new Set([
  "events",
  "http",
  "upstream",
  "zone",
  "server",
  "sticky",
  "ip_hash",
  "set_real_ip_from",
  "real_ip_header",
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

const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/sticky-session/results.tsv"),
  "utf8",
);

describe("sticky-session nginx.conf", () => {
  it("uses only documented directives", () => {
    for (const [name] of statements) expect(DIRECTIVES.has(name ?? ""), name).toBe(true);
  });

  it("puts the same three servers under each upstream", () => {
    for (const name of ["no_affinity", "by_cookie", "by_client_ip"])
      expect(upstream(name).match(/server app-[a-c]:8080/g), name).toHaveLength(3);
    expect(upstream("by_cookie")).toContain("sticky cookie srv_id path=/ httponly;");
    expect(upstream("by_client_ip")).toContain("ip_hash;");
    expect(upstream("no_affinity")).not.toMatch(/sticky|ip_hash|hash/);
  });

  it("is the file nginx -t accepted in the recorded runs", () => {
    expect(results).toContain(
      "nginx_t\tnginx: configuration file /etc/nginx/nginx.conf test is successful",
    );
    expect(results).toContain("nginx_version\t1.30.8");
    const sha = createHash("sha256").update(config).digest("hex");
    expect(results).toContain(`conf_sha256\t${sha}`);
  });
});
