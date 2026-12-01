import { describe, expect, it } from "vitest";

import sql from "@/snippets/two-phase-commit/two_phase_commit.sql?raw";

/*
 * PostgreSQL 17.12 runs this file section by section in research/verify/two-phase-commit/run.sh:
 * PREPARE fails while max_prepared_transactions = 0, the config section enables it after a
 * restart, the prepared row lock blocks a second writer until lock_timeout, the prepared
 * transaction and its locks survive a crash, and COMMIT PREPARED / ROLLBACK PREPARED finish it.
 * This test pins the parts the examples rely on.
 */

/** Statements after a `-- name:` comment, keyed by name. */
function sections(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  let name = "";
  for (const line of text.split("\n")) {
    const header = /^-- ([a-zA-Z]+):/.exec(line);
    if (header?.[1]) name = header[1];
    else if (name && !line.startsWith("--")) result[name] = `${result[name] ?? ""}${line}\n`;
  }
  return Object.fromEntries(Object.entries(result).map(([key, value]) => [key, value.trim()]));
}

const named = sections(sql);

describe("two_phase_commit.sql", () => {
  it("has the config, the table and one section per participant method", () => {
    expect(Object.keys(named)).toEqual([
      "config",
      "ddl",
      "prepare",
      "commitPrepared",
      "rollbackPrepared",
      "inDoubt",
      "locksHeld",
    ]);
  });

  it("enables prepared transactions with a value at least max_connections' default", () => {
    // max_prepared_transactions defaults to 0; the docs suggest at least max_connections (100).
    expect(named.config).toBe("ALTER SYSTEM SET max_prepared_transactions = 100;");
  });

  it("prepares, commits and rolls back the same gid", () => {
    const gid = "'transfer-42:accounts-1'";
    expect(named.prepare).toMatch(new RegExp(`^BEGIN;[\\s\\S]*PREPARE TRANSACTION ${gid};$`));
    expect(named.commitPrepared).toBe(`COMMIT PREPARED ${gid};`);
    expect(named.rollbackPrepared).toBe(`ROLLBACK PREPARED ${gid};`);
  });

  it("finds in-doubt transactions and their locks through pg_prepared_xacts", () => {
    expect(named.inDoubt).toContain("FROM pg_prepared_xacts");
    expect(named.locksHeld).toContain("x.transactionid = p.transaction");
    expect(named.locksHeld).toContain("l.pid IS NULL");
  });
});
