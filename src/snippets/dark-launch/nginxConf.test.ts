import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/dark-launch/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/dark-launch/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find((cells) => cells[5] === node && cells[6] === metric)?.[7];

describe("dark-launch nginx.conf", () => {
  it("is the file nginx ran in the recorded runs, and nginx -t accepted it", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/dark-launch/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(cell("nginx", "config_test")).toContain("test is successful");
  });

  it("mirrors reads only on /, and every method on the /unsafe/ counterexample", () => {
    const code = conf
      .split("\n")
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n");
    expect(code).toContain("mirror /mirror;");
    expect(code).toContain("if ($request_method !~ ^(GET|HEAD)$) {");
    expect(code).toContain("mirror /mirror-all;");
    expect(code.match(/internal;/g)).toHaveLength(2);
  });
});
