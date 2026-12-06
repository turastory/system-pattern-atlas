import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/cdn/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/cdn/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find((cells) => cells[5] === node && cells[6] === metric)?.[7];
const code = conf
  .split("\n")
  .filter((line) => !line.trim().startsWith("#"))
  .join("\n");

describe("cdn nginx.conf", () => {
  it("is the file nginx ran in the recorded runs, and nginx -t accepted it", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/cdn/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(cell("nginx", "config_test")).toContain("test is successful");
  });

  it("has edge servers to the origin and to the shield, and a shield to the origin", () => {
    expect(code).toMatch(/listen 8080;[\s\S]*proxy_pass http:\/\/origin;/);
    expect(code).toMatch(/listen 8081;[\s\S]*proxy_pass http:\/\/shield;/);
    expect(code).toMatch(/listen 8082;[\s\S]*proxy_cache shield;/);
    expect(code.match(/proxy_cache_lock on;/g)).toHaveLength(4);
  });

  it("keys /norm/ on the path alone and refreshes only on X-Purge", () => {
    expect(code).toContain("proxy_cache_key $uri;");
    expect(code.match(/proxy_cache_bypass \$http_x_purge;/g)).toHaveLength(1);
  });
});
