import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/batching/load.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/batching/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find((cells) => cells[5] === node && cells[6] === metric)?.[7] ?? "";

describe("batching load.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/batching/load.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("loaded 7 rows and skipped the bad COPY row with a notice", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain("INSERT 0 3");
    expect(output).toContain("1 row was skipped due to data type incompatibility");
    expect(output).toContain("COPY 2");
    expect(output.trim().endsWith(" 7")).toBe(true);
    expect(sql).toContain("ON_ERROR ignore");
  });
});
