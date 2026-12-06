import { describe, expect, it } from "vitest";

import {
  checksum,
  type Db,
  migrate,
  parseFileName,
  plan,
  statements,
} from "@/snippets/schema-migration/migrate";

const files = [
  { version: 1, name: "create_accounts", sql: "CREATE TABLE accounts (id bigint);" },
  { version: 2, name: "add_email", sql: "ALTER TABLE accounts ADD COLUMN email text;" },
];
const applied = (n: number) =>
  files.slice(0, n).map((f) => ({ version: f.version, name: f.name, checksum: checksum(f.sql) }));

/** A fake database that keeps the ledger and fails any statement containing "boom". */
function fakeDb(dialect: Db["dialect"] = "postgres") {
  const ledger: { version: number; name: string; checksum: string }[] = [];
  const log: string[] = [];
  let pending: typeof ledger = [];
  const db: Db = {
    dialect,
    async query(sql, params = []) {
      log.push(sql);
      if (sql.includes("boom")) throw new Error("boom failed");
      if (sql === "BEGIN" || sql === "START TRANSACTION") pending = [];
      if (sql === "COMMIT") ledger.push(...pending);
      if (sql.startsWith("INSERT INTO schema_migrations"))
        pending.push({
          version: params[0] as number,
          name: params[1] as string,
          checksum: params[2] as string,
        });
      if (sql.startsWith("SELECT version")) return ledger;
      return [];
    },
  };
  return { db, ledger, log };
}

describe("schema-migration migrate", () => {
  it("reads versions and names from file names", () => {
    expect(parseFileName("V3__add_plan.sql")).toEqual({ version: 3, name: "add_plan" });
    expect(() => parseFileName("3_add_plan.sql")).toThrow();
  });

  it("splits statements at line-ending semicolons and drops comments", () => {
    expect(statements("-- note\nALTER TABLE a ADD b int;\nCREATE INDEX i ON a (b);\n")).toEqual([
      "ALTER TABLE a ADD b int",
      "CREATE INDEX i ON a (b)",
    ]);
  });

  it("plans only files after the ledger, in version order", () => {
    expect(plan([...files].reverse(), applied(1)).pending.map((f) => f.version)).toEqual([2]);
    expect(plan(files, applied(2))).toEqual({ pending: [], problems: [] });
  });

  it("refuses edited, missing, duplicate and out-of-order files", () => {
    const edited = [{ ...files[0]!, sql: "CREATE TABLE accounts (id int);" }, files[1]!];
    expect(plan(edited, applied(2)).problems).toEqual(["checksum mismatch V1"]);
    expect(plan(files.slice(1), applied(2)).problems).toEqual(["applied V1 is missing"]);
    expect(plan([...files, files[1]!], applied(0)).problems).toEqual(["duplicate version V2"]);
    const late = [...files, { version: 3, name: "c", sql: "SELECT 1;" }];
    expect(
      plan(late, [...applied(1), { version: 3, name: "c", checksum: checksum("SELECT 1;") }]),
    ).toMatchObject({ pending: [], problems: ["V2 is older than applied V3"] });
  });

  it("records each file with its ledger row in one transaction and stops at a failure", async () => {
    const { db, ledger, log } = fakeDb();
    const bad = [...files, { version: 3, name: "bad", sql: "ALTER TABLE a ADD c int;\nboom;" }];
    const result = await migrate(db, bad);
    expect(result.applied).toEqual([1, 2]);
    expect(result.failed).toMatchObject({ version: 3, statement: 2 });
    expect(ledger.map((row) => row.version)).toEqual([1, 2]);
    expect(log.at(-1)).toBe("ROLLBACK");
    expect(log).toContain(
      "INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)",
    );
  });

  it("uses MySQL placeholders and START TRANSACTION", async () => {
    const { db, log } = fakeDb("mysql");
    await migrate(db, files);
    expect(log).toContain("START TRANSACTION");
    expect(log).toContain(
      "INSERT INTO schema_migrations (version, name, checksum) VALUES (?, ?, ?)",
    );
  });
});
