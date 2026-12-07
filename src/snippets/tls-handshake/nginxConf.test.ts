import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/tls-handshake/nginx.conf?raw";

/*
 * nginx itself checks this file in research/verify/tls-handshake/run.sh (`nginx -t` on
 * nginx:stable-alpine, nginx 1.30.8), then serves the recorded run with it; the result is in
 * evidence/verify/tls-handshake/results.tsv. Directives are read the way
 * https://nginx.org/en/docs/http/ngx_http_ssl_module.html defines them (read 2026-12-07).
 */

const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/tls-handshake/results.tsv"),
  "utf8",
);
const directive = (name: string) =>
  config.match(new RegExp(`^\\s*${name}\\s+([^;]+);`, "m"))?.[1]?.trim();

describe("tls handshake nginx.conf", () => {
  it("passed nginx -t in the recorded run", () => {
    expect(results).toMatch(/^nginx_t\tsuccessful$/m);
  });

  it("offers TLS 1.2 and 1.3 and keeps sessions for resumption", () => {
    expect(directive("ssl_protocols")).toBe("TLSv1.2 TLSv1.3");
    expect(directive("ssl_session_cache")).toMatch(/^shared:SSL:\d+m$/);
    expect(directive("ssl_session_tickets")).toBe("on");
  });

  it("refuses unsafe methods sent as early data with 425", () => {
    expect(directive("ssl_early_data")).toBe("on");
    expect(config).toMatch(/"1:1"\s+1;/);
    expect(config).toMatch(/if \(\$too_early\) \{\s*return 425;/);
    expect(results).toMatch(/^early_post\t425 accepted$/m);
  });
});
