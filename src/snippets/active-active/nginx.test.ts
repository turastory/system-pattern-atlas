import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/active-active/nginx.conf?raw";

/*
 * nginx itself checks this file in research/verify/active-active/run.sh (nginx -t,
 * nginx:1.29.3-alpine) and then serves the recorded run with it. This test keeps the upstream
 * parameters to the documented ones.
 * server parameters: https://nginx.org/en/docs/http/ngx_http_upstream_module.html#server
 * proxy_next_upstream: https://nginx.org/en/docs/http/ngx_http_proxy_module.html (read 2026-12-06).
 */
const SERVER_PARAMETERS = new Set([
  "weight",
  "max_conns",
  "max_fails",
  "fail_timeout",
  "backup",
  "down",
  "resolve",
  "route",
  "service",
  "slow_start",
  "drain",
]);

const servers = [...config.matchAll(/^\s*server\s+(\S+:\d+)\s+([^;]*);/gm)].map((match) => ({
  address: match[1],
  params: Object.fromEntries(
    (match[2] ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part.split("=") as [string, string]),
  ),
}));

describe("nginx.conf", () => {
  it("puts two sides in the upstream with documented parameters only", () => {
    expect(servers).toHaveLength(2);
    for (const server of servers)
      for (const name of Object.keys(server.params)) expect(SERVER_PARAMETERS).toContain(name);
  });

  it("gives both sides the same failure accounting", () => {
    expect(servers[0]?.params).toEqual(servers[1]?.params);
    expect(servers[0]?.params.max_fails).toBe("1");
  });

  it("retries a failed request on the other side", () => {
    expect(config).toMatch(/proxy_next_upstream\s+error\s+timeout;/);
  });

  it("passed nginx -t", () => {
    const log = readFileSync(
      resolve(process.cwd(), "evidence/verify/active-active/nginx-t.log"),
      "utf8",
    );
    expect(log).toContain("test is successful");
  });
});
