import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/chain-of-responsibility/Caddyfile?raw";

/*
 * research/verify/chain-of-responsibility/run.sh adapts this file with Caddy 2.11.9
 * (`caddy adapt --validate`) and lists its HTTP handlers in chain order. The same run adapts the
 * same two directives written response first: outside a route block the adapter put
 * authentication first; inside route it kept the written order. Caddy docs: "The contents of
 * the route directive ignores all the above rules, and preserves the order the directives
 * appear within" (https://caddyserver.com/docs/caddyfile/directives,
 * "Sorting algorithm").
 */
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/chain-of-responsibility/results.tsv"),
  "utf8",
);
const directives = config
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => /^(basic_auth|respond)\b/.test(line))
  .map((line) => line.split(" ")[0]);

describe("chain-of-responsibility Caddyfile", () => {
  it("keeps auth first and a catch-all 404 last inside one route block", () => {
    expect(config).toMatch(/^\s*route \{$/m);
    expect(directives).toEqual(["basic_auth", "respond", "respond", "respond"]);
    expect(config).toMatch(/respond "not found" 404\n\s*\}\n\}/);
  });

  it("validated with this handler order in the recorded run", () => {
    expect(results).toContain("caddy\tv2.11.9");
    expect(results).toContain(
      "caddy_snippet\tvalidate=OK handlers=authentication,static_response,static_response,static_response",
    );
    expect(results).toContain("caddy_sorted\tauthentication,static_response");
    expect(results).toContain("caddy_literal\tstatic_response,authentication");
  });
});
