import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/consistent-hashing/nginx.conf?raw";

/**
 * Directives from the nginx documentation, read 2026-12-06:
 * https://nginx.org/en/docs/http/ngx_http_upstream_module.html#hash
 * - hash key [consistent] (upstream, since 1.7.2); consistent uses ketama consistent hashing
 * research/verify/consistent-hashing/run.sh runs `nginx -t` on this file with nginx 1.30.8 and
 * sends 10,000 keys through it with four and five servers.
 */
const DIRECTIVES: ReadonlySet<string> = new Set([
  "events",
  "http",
  "upstream",
  "hash",
  "server",
  "listen",
  "location",
  "proxy_pass",
  "return",
]);

const statements = config
  .split("\n")
  .map((line) => line.replace(/#.*/, "").trim())
  .filter((line) => line !== "" && line !== "}")
  .map((line) => line.replace(/[;{]$/, "").replace(/\{\}$/, "").trim().split(/\s+/));

const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/consistent-hashing/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (run: string, metric: string) =>
  rows.find((cells) => cells[0] === run && cells[6] === metric)?.[7] ?? "";

describe("consistent-hashing nginx.conf", () => {
  it("uses only documented directives", () => {
    for (const [name] of statements) expect(DIRECTIVES.has(name ?? ""), name).toBe(true);
  });

  it("hashes the key argument with ketama over four upstream servers", () => {
    expect(statements.find(([first]) => first === "hash")).toEqual([
      "hash",
      "$arg_key",
      "consistent",
    ]);
    const start = config.indexOf("upstream cache");
    const upstream = config.slice(start, config.indexOf("}", start));
    expect(upstream.match(/server 127\.0\.0\.1:900\d;/g)).toHaveLength(4);
  });

  it("is the file nginx -t accepted in the recorded runs", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/consistent-hashing/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(
      cell("ch/snippet", "snippet_sha256"),
    );
    expect(cell("ch/snippet", "nginx_t")).toContain("test is successful");
    expect(Number(cell("ch/nginx-consistent-4to5", "moved_fraction"))).toBeLessThan(0.25);
    expect(Number(cell("ch/nginx-hash-4to5", "moved_fraction"))).toBeGreaterThan(0.75);
  });
});
