import { describe, expect, it } from "vitest";

import config from "@/snippets/graceful-degradation/nginx.conf?raw";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/graceful-degradation/simulation";

/*
 * nginx itself loads this file in research/verify/graceful-degradation/run.sh (`nginx -t` and a
 * fault test with stand-in APIs, nginx 1.30.7). This test keeps the file in line with the
 * simulation. Directives: https://nginx.org/en/docs/http/ngx_http_proxy_module.html and
 * https://nginx.org/en/docs/http/ngx_http_core_module.html#error_page (read 2026-12-01).
 */

/** The directives inside `location <path> { ... }`, as name -> argument string. */
function location(path: string): Record<string, string> {
  const start = config.indexOf(`location ${path} {`);
  if (start < 0) throw new Error(`no location ${path}`);
  // The block ends at the first line that holds only "}" (the fallback body has braces too).
  const open = config.indexOf("{", start) + 1;
  const body = config.slice(open, open + config.slice(open).search(/\n\s*}\s*\n/));
  const directives: Record<string, string> = {};
  for (const line of body.split("\n")) {
    const match = /^\s*([a-z_]+)\s+(.*);\s*$/.exec(line);
    if (match) directives[match[1]!] = match[2]!;
  }
  return directives;
}

/** nginx time like "300ms" or "2s", in ms. */
function ms(value: string | undefined): number {
  const match = /^(\d+)(ms|s)$/.exec(value ?? "");
  if (!match) throw new Error(`not an nginx time: ${value}`);
  return Number(match[1]) * (match[2] === "s" ? 1000 : 1);
}

const { parts } = THUMBNAIL_SCENARIO.base;

describe("graceful degradation nginx.conf", () => {
  it("gives the essential part the long timeout and no fallback", () => {
    const product = location("/api/product/");
    expect(ms(product.proxy_read_timeout)).toBe(parts.product.timeoutMs);
    expect(product.error_page).toBeUndefined();
    expect(product.proxy_cache_use_stale).toBeUndefined();
  });

  it("serves stale reviews on errors and timeouts, with the simulation's timeout and freshness", () => {
    const reviews = location("/api/reviews/");
    expect(ms(reviews.proxy_read_timeout)).toBe(parts.reviews.timeoutMs);
    expect(ms(reviews.proxy_cache_valid?.split(" ").at(-1))).toBe(parts.reviews.cacheValidMs);
    expect(reviews.proxy_cache_use_stale?.split(" ")).toEqual(
      expect.arrayContaining(["error", "timeout"]),
    );
  });

  it("answers recommendations with the simulation's static default on errors and timeouts", () => {
    const recommendations = location("/api/recommendations/");
    expect(ms(recommendations.proxy_read_timeout)).toBe(parts.recommendations.timeoutMs);
    expect(recommendations.proxy_intercept_errors).toBe("on");
    expect(recommendations.error_page).toBe("500 502 503 504 = @recommendations_fallback");
    const fallback = location("@recommendations_fallback");
    const body = JSON.parse(/^200 '(.*)'$/.exec(fallback.return ?? "")![1]!);
    expect(body).toEqual({ items: [parts.recommendations.staticFallback], degraded: true });
  });
});
