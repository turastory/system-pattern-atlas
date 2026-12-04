import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/online-ddl/migration.sql?raw";

/**
 * Clauses as documented for MySQL 8.4 (ALTER TABLE, read 2026-12-04): ALGORITHM is one of
 * DEFAULT, INSTANT, INPLACE, COPY; LOCK is one of DEFAULT, NONE, SHARED, EXCLUSIVE, and LOCK
 * can't be given with ALGORITHM=INSTANT (MySQL 8.4.13 refused it with ERROR 1221).
 * https://dev.mysql.com/doc/refman/8.4/en/alter-table.html
 * https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-performance.html
 * The file itself ran on mysql:8.4.13 against a 1,000,000-row table
 * (research/verify/online-ddl/verify-snippets.sh, copied to evidence/).
 */
const statements = sql
  .split(";")
  .map((part) => part.replace(/^\s*--.*$/gm, "").trim())
  .filter(Boolean);
const alters = statements.filter((statement) => statement.startsWith("ALTER TABLE"));

describe("online-ddl migration.sql", () => {
  it("names the algorithm in every ALTER TABLE", () => {
    expect(alters).toHaveLength(2);
    for (const alter of alters) expect(alter).toMatch(/ALGORITHM=(INSTANT|INPLACE)\b/);
  });

  it("asks for no lock on in-place changes and none on instant ones", () => {
    for (const alter of alters) {
      if (alter.includes("ALGORITHM=INPLACE")) expect(alter).toMatch(/LOCK=NONE\b/);
      if (alter.includes("ALGORITHM=INSTANT")) expect(alter).not.toMatch(/LOCK=/);
    }
  });

  it("bounds the metadata lock wait and restores it", () => {
    expect(statements[0]).toMatch(/^SET SESSION lock_wait_timeout = [1-9]\d*$/);
    expect(statements.at(-1)).toBe("SET SESSION lock_wait_timeout = DEFAULT");
  });

  it("ran on MySQL 8.4 without copying the table", () => {
    const log = readFileSync(
      resolve(process.cwd(), "evidence/verify/online-ddl/verify-snippets.log"),
      "utf8",
    );
    expect(log).toContain("check=migration-sql statements=4");
    expect(log).toMatch(/check=migration-sql statement=2 .*affected=0 .*table_id_changed=false/);
    expect(log).toMatch(/check=migration-sql statement=3 .*affected=0 .*table_id_changed=false/);
    expect(log).not.toMatch(/result=fail/);
  });
});
