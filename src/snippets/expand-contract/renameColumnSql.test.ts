import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CONTRACT_SQL, EXPAND_SQL } from "@/snippets/expand-contract/expandContract";
import sql from "@/snippets/expand-contract/rename-column.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/expand-contract/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "ec/snippet" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("expand-contract rename-column.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/expand-contract/rename-column.sql"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("printed what the comments describe and matches the TypeScript migrations", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain("INSERT 0 25000");
    // The backfill check found no row left to copy.
    expect(output).toMatch(/DO 0 ALTER TABLE/);
    expect(output).toMatch(/id NO, email NO, full_name NO$/);
    expect(output).not.toContain("ERROR");
    for (const statement of [...EXPAND_SQL, ...CONTRACT_SQL]) expect(sql).toContain(statement);
  });
});
