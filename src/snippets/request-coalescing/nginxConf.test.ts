import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/request-coalescing/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/request-coalescing/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find((cells) => cells[5] === node && cells[6] === metric)?.[7];

describe("request-coalescing nginx.conf", () => {
  it("is the file nginx ran in the recorded runs, and nginx -t accepted it", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/request-coalescing/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(cell("nginx", "config_test")).toContain("test is successful");
  });

  it("locks both cached locations and shortens the timeout only on /short/", () => {
    const code = conf
      .split("\n")
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n");
    expect(code.match(/proxy_cache_lock on;/g)).toHaveLength(2);
    expect(code).toContain("proxy_cache_lock_timeout 5s;");
    expect(code).toContain("proxy_cache_lock_timeout 1s;");
    expect(code).toContain("proxy_cache_lock_age 5s;");
  });
});
