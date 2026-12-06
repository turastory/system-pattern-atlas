import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/n-plus-one/n-plus-one.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/n-plus-one/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find((cells) => cells[5] === node && cells[6] === metric)?.[7] ?? "";

describe("n-plus-one n-plus-one.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/n-plus-one/n-plus-one.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("counted the per-post query three times in pg_stat_statements", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain("3|SELECT id, name FROM authors WHERE id = $1");
    expect(output).toContain("1|SELECT id, name FROM authors WHERE id IN ($1, $2, $3)");
    expect(output).toContain("6|post 6|author 1");
    expect(sql).toContain("pg_stat_statements");
  });
});
