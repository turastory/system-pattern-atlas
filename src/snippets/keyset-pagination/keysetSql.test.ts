import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/keyset-pagination/keyset.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/keyset-pagination/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "ks/snippet" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("keyset-pagination keyset.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/keyset-pagination/keyset.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("read 50005 index entries for OFFSET 50000 and 5 for the keyset page", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain(
      "Index Scan Backward using events_created_id on events (actual rows=50005 loops=1)",
    );
    expect(output).toContain(
      "Index Scan Backward using events_created_id on events (actual rows=5 loops=1)",
    );
    expect(output).toContain("Index Cond: (ROW(created_at, id) < ROW(");
    // Page 1 ends at id 99996; the keyset page after it starts at 99995.
    expect(output).toContain("99996|2026-01-01 09:15:32+00|event 99996 Limit");
    expect(output).toContain("rows=50005 loops=1) 99995|2026-01-01 09:15:31+00|event 99995");
    expect(sql).toContain("WHERE (created_at, id) <");
  });
});
