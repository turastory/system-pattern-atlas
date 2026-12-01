import { describe, expect, it } from "vitest";

import {
  beginSnapshot,
  inSnapshot,
  isWriteConflict,
  readSnapshot,
  type SqlSession,
} from "@/snippets/snapshot-isolation/snapshotIsolation";

function fakeSession(failOn: (sql: string) => object | null = () => null) {
  const log: string[] = [];
  const session: SqlSession = {
    query: async (sql) => {
      log.push(sql);
      const error = failOn(sql);
      if (error) throw Object.assign(new Error("could not serialize access"), error);
      return [];
    },
  };
  return { session, log };
}

const noWait = { sleep: async () => {} };

describe("beginSnapshot", () => {
  it("uses REPEATABLE READ on PostgreSQL", () => {
    expect(beginSnapshot("postgresql")).toEqual(["BEGIN ISOLATION LEVEL REPEATABLE READ"]);
    expect(beginSnapshot("postgresql", { readOnly: true })).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
    ]);
  });

  it("takes the InnoDB snapshot at START TRANSACTION", () => {
    expect(beginSnapshot("mysql", { readOnly: true })).toEqual([
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ",
      "START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY",
    ]);
  });
});

describe("readSnapshot", () => {
  it("runs every query of the report in one read-only snapshot transaction", async () => {
    const { session, log } = fakeSession();
    await readSnapshot(session, "postgresql", async (tx) => {
      await tx.query("SELECT sum(balance) FROM accounts");
      await tx.query("SELECT count(*) FROM receipts");
    });
    expect(log).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
      "SELECT sum(balance) FROM accounts",
      "SELECT count(*) FROM receipts",
      "COMMIT",
    ]);
  });

  it("rolls back and rethrows when a query fails", async () => {
    const { session, log } = fakeSession((sql) =>
      sql.startsWith("SELECT") ? { errno: 1146 } : null,
    );
    await expect(
      readSnapshot(session, "mysql", (tx) => tx.query("SELECT * FROM missing")),
    ).rejects.toMatchObject({ errno: 1146 });
    expect(log.at(-1)).toBe("ROLLBACK");
  });
});

describe("inSnapshot", () => {
  it("retries on a new snapshot after a concurrent update error", async () => {
    let updates = 0;
    const { session, log } = fakeSession((sql) =>
      sql.startsWith("UPDATE") && updates++ === 0 ? { code: "40001" } : null,
    );
    await inSnapshot(
      session,
      async (tx) => {
        await tx.query("SELECT v FROM kv WHERE k = 'x'");
        await tx.query("UPDATE kv SET v = 11 WHERE k = 'x'");
      },
      noWait,
    );
    expect(log).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ",
      "SELECT v FROM kv WHERE k = 'x'",
      "UPDATE kv SET v = 11 WHERE k = 'x'",
      "ROLLBACK",
      "BEGIN ISOLATION LEVEL REPEATABLE READ",
      "SELECT v FROM kv WHERE k = 'x'",
      "UPDATE kv SET v = 11 WHERE k = 'x'",
      "COMMIT",
    ]);
  });

  it("does not retry other errors and stops after maxAttempts", async () => {
    const other = fakeSession((sql) => (sql.startsWith("UPDATE") ? { code: "23505" } : null));
    await expect(
      inSnapshot(other.session, (tx) => tx.query("UPDATE kv SET v = 1"), noWait),
    ).rejects.toMatchObject({ code: "23505" });
    expect(other.log.filter((sql) => sql.startsWith("BEGIN"))).toHaveLength(1);

    const always = fakeSession((sql) => (sql.startsWith("UPDATE") ? { code: "40001" } : null));
    await expect(
      inSnapshot(always.session, (tx) => tx.query("UPDATE kv SET v = 1"), {
        maxAttempts: 2,
        ...noWait,
      }),
    ).rejects.toMatchObject({ code: "40001" });
    expect(always.log.filter((sql) => sql.startsWith("BEGIN"))).toHaveLength(2);
  });

  it("treats only 40001 as a write conflict", () => {
    expect(isWriteConflict({ code: "40001" })).toBe(true);
    expect(isWriteConflict({ code: "40P01" })).toBe(false);
    expect(isWriteConflict(undefined)).toBe(false);
  });
});
