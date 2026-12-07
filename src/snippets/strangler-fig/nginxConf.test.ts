import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/strangler-fig/nginx.conf?raw";
import { MIGRATION } from "@/snippets/strangler-fig/strangler";

/*
 * research/verify/strangler-fig/run.sh checks this file with `nginx -t` (nginx 1.30.8) and runs
 * every migration step through it, uncommenting the "# step k" lines up to the step. Directives
 * from the nginx docs, read 2026-12-07: map (ngx_http_map_module: regex values with "~", the
 * first matching regex in file order wins, default), proxy_pass with a variable naming an
 * upstream group (ngx_http_proxy_module), upstream keepalive (ngx_http_upstream_module).
 */
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/strangler-fig/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);

/** The map lines that move an endpoint: [pattern, commented out, step]. */
const steps = [...conf.matchAll(/^ *(# )?"~\^([A-Z]+ [^"]+)" +modern; +# step (\d)$/gm)].map(
  (match) => [match[2], Boolean(match[1]), Number(match[3])] as const,
);

describe("strangler-fig nginx.conf", () => {
  it("is the file nginx -t accepted in the recorded runs", () => {
    expect(results.nginx_t).toBe("test is successful");
    const sha = createHash("sha256").update(conf).digest("hex");
    expect(results.conf_sha256).toBe(sha);
  });

  it("names the endpoints of the TypeScript MIGRATION table in the same order", () => {
    expect(steps.map(([pattern, , step]) => [pattern, step])).toEqual(
      MIGRATION.map((rule) => [`${rule.method} ${rule.path}${rule.exact ? "$" : ""}`, rule.step]),
    );
  });

  it("is step 2: catalog and order reads moved, writes and customers not yet", () => {
    expect(steps.map(([, commented]) => commented)).toEqual([false, false, true, true]);
    expect(conf).toMatch(/default +legacy;/);
    expect(conf).toContain("proxy_pass http://$backend;");
  });
});
