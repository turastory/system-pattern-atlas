import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/rollback/migration.sql?raw";

/*
 * research/verify/rollback/run.mjs ran both sections of this file with
 * `psql --single-transaction -v ON_ERROR_STOP=1` on PostgreSQL 17.12 (rb/sql-check) and the up
 * and down sections during rb/migration. Format: https://github.com/amacneil/dbmate (read
 * 2026-12-06): `-- migrate:up` and `-- migrate:down` sections, each run in a transaction.
 */
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/rollback/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (run: string, metric: string) =>
  rows.find((cells) => cells[0] === run && cells[6] === metric)?.[7] ?? "";

describe("rollback migration.sql", () => {
  it("has one up and one down section in dbmate's format", () => {
    expect(sql.match(/^-- migrate:up$/gm)).toHaveLength(1);
    expect(sql.match(/^-- migrate:down$/gm)).toHaveLength(1);
    expect(sql.indexOf("-- migrate:up")).toBeLessThan(sql.indexOf("-- migrate:down"));
  });

  it("is the file the recorded runs ran", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/rollback/migration.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(
      cell("rb/env", "migration_sql_sha256"),
    );
  });

  it("ran up, brought the column back empty, and failed down once on_hold was stored", () => {
    expect(cell("rb/sql-check", "up")).toMatch(/^exit=0/);
    expect(cell("rb/sql-check", "down_clean")).toMatch(/^exit=0/);
    const [nulls, total] = cell("rb/sql-check", "legacy_total_null_after_down").split("/");
    expect(nulls).toBe(total);
    expect(cell("rb/sql-check", "down_after_on_hold")).toMatch(/^exit=[1-9]/);
    expect(cell("rb/sql-check", "down_after_on_hold")).toContain("is violated by some row");
    expect(cell("rb/sql-check", "columns_after_failed_down")).not.toContain("legacy_total");
  });
});
