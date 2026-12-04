import { describe, expect, it } from "vitest";

import query from "@/snippets/dirty-read/read_uncommitted_sessions.sql?raw";

/**
 * Tables and columns from the MySQL 8.4 Reference Manual, read 2026-12-04:
 * - performance_schema.variables_by_thread: THREAD_ID, VARIABLE_NAME, VARIABLE_VALUE
 *   https://dev.mysql.com/doc/refman/8.4/en/performance-schema-system-variable-tables.html
 * - performance_schema.threads: THREAD_ID, PROCESSLIST_ID, PROCESSLIST_USER, PROCESSLIST_HOST
 *   https://dev.mysql.com/doc/refman/8.4/en/performance-schema-threads-table.html
 * - transaction_isolation values use dashes: READ-UNCOMMITTED, READ-COMMITTED, ...
 *   https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html
 * The file itself ran on mysql:8.4.13 in Docker and listed a session set to READ UNCOMMITTED
 * (research/verify/dirty-read/verify-config.sh).
 */
const COLUMNS: Readonly<Record<string, readonly string[]>> = {
  v: ["THREAD_ID", "VARIABLE_NAME", "VARIABLE_VALUE"],
  t: ["THREAD_ID", "PROCESSLIST_ID", "PROCESSLIST_USER", "PROCESSLIST_HOST"],
};

const statements = query
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

describe("read_uncommitted_sessions.sql", () => {
  it("only reads: two SELECT statements", () => {
    expect(statements).toHaveLength(2);
    for (const statement of statements) expect(statement).toMatch(/^SELECT\b/);
  });

  it("uses documented performance_schema columns", () => {
    const used = [...query.matchAll(/\b([vt])\.([A-Z_]+)/g)];
    expect(used.length).toBeGreaterThan(0);
    for (const [, alias = "", column = ""] of used) {
      expect(COLUMNS[alias], `${alias}.${column}`).toContain(column);
    }
  });

  it("matches the documented option value for READ UNCOMMITTED", () => {
    expect(query).toContain("VARIABLE_VALUE = 'READ-UNCOMMITTED'");
  });
});
