import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/schema-migration/migration.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/schema-migration/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "sm/snippet" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("schema-migration migration.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/schema-migration/migration.sql"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("printed what the comments describe", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain("INSERT 0 100000");
    // The two ADD COLUMNs kept the table file; the type change replaced it.
    expect(output).toMatch(/ALTER TABLE ALTER TABLE ALTER TABLE t CREATE INDEX/);
    expect(output).toMatch(/ALTER TABLE f 100000\|100000\|100000$/);
    expect(output).not.toContain("ERROR");
    expect(sql).toContain("SET lock_timeout = '2s'");
    expect(sql).toContain("CREATE INDEX CONCURRENTLY");
    expect(sql).toContain("NOT VALID");
  });
});
