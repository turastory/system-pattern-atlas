import { describe, expect, it } from "vitest";

import config from "@/snippets/cache-stampede/nginx.conf?raw";

/**
 * Directives from the nginx documentation (ngx_http_proxy_module, ngx_http_upstream_module,
 * ngx_http_core_module, ngx_http_headers_module), read 2026-12-01:
 * https://nginx.org/en/docs/http/ngx_http_proxy_module.html
 * - proxy_cache_lock on | off (default off, 1.1.12)
 * - proxy_cache_lock_timeout time (default 5s, 1.1.12); after it the response is not cached
 * - proxy_cache_lock_age time (default 5s, 1.7.8)
 * - proxy_cache_use_stale ... updating ...; proxy_cache_background_update on | off (1.11.10)
 * research/verify/cache-stampede/run.sh runs `nginx -t` on this file with nginx 1.30.7 and
 * sends crowds of requests through it.
 */
const DIRECTIVES: ReadonlySet<string> = new Set([
  "proxy_cache_path",
  "upstream",
  "server",
  "listen",
  "location",
  "proxy_pass",
  "proxy_cache",
  "proxy_cache_valid",
  "proxy_cache_lock",
  "proxy_cache_lock_timeout",
  "proxy_cache_lock_age",
  "proxy_cache_use_stale",
  "proxy_cache_background_update",
  "add_header",
]);
const USE_STALE = new Set([
  "error",
  "timeout",
  "invalid_header",
  "updating",
  "http_500",
  "http_502",
  "http_503",
  "http_504",
  "http_403",
  "http_404",
  "http_429",
  "off",
]);

const statements = config
  .split("\n")
  .map((line) => line.replace(/#.*/, "").trim())
  .filter((line) => line !== "" && line !== "}")
  .map((line) => line.replace(/[;{]$/, "").trim().split(/\s+/));
const directive = (name: string) => statements.find(([first]) => first === name)?.slice(1);

describe("cache-stampede nginx.conf", () => {
  it("uses only documented directives", () => {
    for (const [name] of statements) expect(DIRECTIVES.has(name ?? ""), name).toBe(true);
  });

  it("locks misses and serves stale while updating", () => {
    expect(directive("proxy_cache_lock")).toEqual(["on"]);
    expect(directive("proxy_cache_background_update")).toEqual(["on"]);
    const useStale = directive("proxy_cache_use_stale") ?? [];
    expect(useStale).toContain("updating");
    for (const value of useStale) expect(USE_STALE.has(value), value).toBe(true);
  });

  it("caches for 10 s, the TTL the simulation's proxy_cache_valid is scaled from", () => {
    expect(directive("proxy_cache_valid")).toEqual(["200", "10s"]);
    expect(directive("proxy_cache_lock_timeout")).toEqual(["5s"]);
    expect(directive("proxy_cache_lock_age")).toEqual(["5s"]);
  });
});
