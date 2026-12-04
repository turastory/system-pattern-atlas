import { describe, expect, it } from "vitest";

import sql from "@/snippets/read-skew/read_skew.sql?raw";

/*
 * research/verify/read-skew/verify-snippets.sh runs every section on postgres:17.12 and
 * mysql:8.4.13 (snapshotPostgres on PostgreSQL only, snapshotMysql on MySQL only) with the
 * transfer section committed between the two reads, and checks that each sum is 100.
 * This test pins the parts the page and that script rely on.
 */

/** Statements after a `-- name:` comment, keyed by name. */
function sections(text: string): Record<string, string[]> {
  const result: Record<string, string> = {};
  let name = "";
  for (const line of text.split("\n")) {
    const header = /^-- ([a-zA-Z]+):/.exec(line);
    if (header?.[1]) name = header[1];
    else if (name && !line.startsWith("--")) result[name] = `${result[name] ?? ""}${line}\n`;
  }
  return Object.fromEntries(
    Object.entries(result).map(([key, value]) => [
      key,
      value
        .split(";")
        .map((statement) => statement.trim())
        .filter(Boolean),
    ]),
  );
}

const named = sections(sql);

describe("read_skew.sql", () => {
  it("has the table, the transfer and the three ways to read", () => {
    expect(Object.keys(named)).toEqual([
      "ddl",
      "transfer",
      "snapshotPostgres",
      "snapshotMysql",
      "oneStatement",
      "lockBoth",
    ]);
  });

  it("moves 10 from x to y in one transaction", () => {
    expect(named.transfer).toEqual([
      "BEGIN",
      "UPDATE accounts SET balance = balance - 10 WHERE id = 'x'",
      "UPDATE accounts SET balance = balance + 10 WHERE id = 'y'",
      "COMMIT",
    ]);
  });

  it("reads both balances inside a read-only REPEATABLE READ snapshot", () => {
    expect(named.snapshotPostgres?.[0]).toBe("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    expect(named.snapshotMysql?.slice(0, 2)).toEqual([
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ",
      "START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY",
    ]);
    for (const reads of [named.snapshotPostgres, named.snapshotMysql]) {
      expect(reads?.filter((statement) => statement.startsWith("SELECT"))).toHaveLength(2);
      expect(reads?.at(-1)).toBe("COMMIT");
    }
  });

  it("reads in one statement, or locks both rows in one locking read", () => {
    expect(named.oneStatement).toHaveLength(1);
    expect(named.lockBoth?.[1]).toMatch(/FOR SHARE$/);
  });
});
