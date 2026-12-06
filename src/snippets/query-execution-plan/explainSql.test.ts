import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/query-execution-plan/explain.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/query-execution-plan/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "qp/snippet" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("query-execution-plan explain.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/query-execution-plan/explain.sql"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("printed the plans the comments describe", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain("Rows Removed by Filter: 99900");
    expect(output).toContain("Index Only Scan using orders_customer on orders");
    expect(output).toContain("Heap Fetches: 0");
    expect(output).toMatch(
      /Index Scan using orders_status on orders\s+Index Cond: \(status = 'pending'::text\)/,
    );
    expect(output).toMatch(/Seq Scan on orders\s+Filter: \(status = 'shipped'::text\)/);
    expect(output).toMatch(/ 0 ROLLBACK 100$/);
    expect(sql).toContain("BEGIN;");
  });
});
