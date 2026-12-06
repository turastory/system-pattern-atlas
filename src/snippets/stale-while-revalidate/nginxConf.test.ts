import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/stale-while-revalidate/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/stale-while-revalidate/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
// The latest row wins: sw/conf-recheck re-ran nginx -t after a comment-only edit.
const cell = (node: string, metric: string) =>
  rows.findLast((cells) => cells[5] === node && cells[6] === metric)?.[7];

describe("stale-while-revalidate nginx.conf", () => {
  it("is the file nginx ran in the recorded runs, and nginx -t accepted it", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/stale-while-revalidate/nginx.conf"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(cell("nginx", "config_test")).toContain("test is successful");
  });

  it("turns on the background update and locks only the /lock/ location", () => {
    const code = conf
      .split("\n")
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n");
    expect(code).toContain("proxy_cache_background_update on;");
    expect(code.match(/proxy_cache_lock on;/g)).toHaveLength(1);
    expect(code).not.toContain("proxy_cache_use_stale");
  });
});
