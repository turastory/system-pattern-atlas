import { describe, expect, it } from "vitest";

import {
  beginStatements,
  inTransaction,
  ISOLATION_LEVELS,
  mustRetryTransaction,
  type SqlSession,
} from "@/snippets/isolation-levels/isolationLevels";

/** Records every statement and throws the error `failOn` returns, the way the drivers do. */
function fakeSession(failOn: (sql: string) => object | null) {
  const log: string[] = [];
  const session: SqlSession = {
    query: async (sql) => {
      log.push(sql);
      const error = failOn(sql);
      if (error) throw Object.assign(new Error("rolled back"), error);
      return [];
    },
  };
  return { session, log };
}

const noWait = { sleep: async () => {} };

describe("beginStatements", () => {
  it("names the level on PostgreSQL's BEGIN", () => {
    expect(beginStatements("postgresql", "REPEATABLE READ")).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ",
    ]);
  });

  it("sets the next transaction's level before START TRANSACTION on MySQL", () => {
    expect(beginStatements("mysql", "SERIALIZABLE")).toEqual([
      "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE",
      "START TRANSACTION",
    ]);
  });

  it("covers the four ANSI level names", () => {
    expect(ISOLATION_LEVELS).toEqual([
      "READ UNCOMMITTED",
      "READ COMMITTED",
      "REPEATABLE READ",
      "SERIALIZABLE",
    ]);
  });
});

describe("mustRetryTransaction", () => {
  it("retries PostgreSQL 40001 and 40P01 only", () => {
    expect(mustRetryTransaction("postgresql", { code: "40001" })).toBe(true);
    expect(mustRetryTransaction("postgresql", { code: "40P01" })).toBe(true);
    expect(mustRetryTransaction("postgresql", { code: "23505" })).toBe(false);
    expect(mustRetryTransaction("postgresql", null)).toBe(false);
  });

  it("retries MySQL deadlocks (1213) but not lock wait timeouts (1205)", () => {
    expect(mustRetryTransaction("mysql", { errno: 1213, sqlState: "40001" })).toBe(true);
    expect(mustRetryTransaction("mysql", { errno: 1205 })).toBe(false);
  });
});

describe("inTransaction", () => {
  it("reruns the whole transaction after MySQL rolls it back for a deadlock", async () => {
    let updates = 0;
    const { session, log } = fakeSession((sql) =>
      sql.startsWith("UPDATE") && updates++ === 0 ? { errno: 1213 } : null,
    );
    await inTransaction(
      session,
      "mysql",
      "SERIALIZABLE",
      async (tx) => {
        await tx.query("SELECT v FROM kv WHERE k = 'x'");
        await tx.query("UPDATE kv SET v = 11 WHERE k = 'x'");
      },
      noWait,
    );
    expect(log).toEqual([
      "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE",
      "START TRANSACTION",
      "SELECT v FROM kv WHERE k = 'x'",
      "UPDATE kv SET v = 11 WHERE k = 'x'",
      "ROLLBACK",
      "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE",
      "START TRANSACTION",
      "SELECT v FROM kv WHERE k = 'x'",
      "UPDATE kv SET v = 11 WHERE k = 'x'",
      "COMMIT",
    ]);
  });

  it("retries a PostgreSQL COMMIT that fails with 40001", async () => {
    let commits = 0;
    const { session, log } = fakeSession((sql) =>
      sql === "COMMIT" && commits++ === 0 ? { code: "40001" } : null,
    );
    await expect(
      inTransaction(session, "postgresql", "SERIALIZABLE", async () => "done", noWait),
    ).resolves.toBe("done");
    expect(log.filter((sql) => sql.startsWith("BEGIN"))).toHaveLength(2);
  });

  it("rethrows other errors at once and gives up after maxAttempts", async () => {
    const unique = fakeSession((sql) => (sql === "COMMIT" ? { code: "23505" } : null));
    await expect(
      inTransaction(unique.session, "postgresql", "READ COMMITTED", async () => 1, noWait),
    ).rejects.toMatchObject({ code: "23505" });
    expect(unique.log.filter((sql) => sql.startsWith("BEGIN"))).toHaveLength(1);

    const always = fakeSession((sql) => (sql === "COMMIT" ? { code: "40001" } : null));
    await expect(
      inTransaction(always.session, "postgresql", "SERIALIZABLE", async () => 1, {
        maxAttempts: 3,
        ...noWait,
      }),
    ).rejects.toMatchObject({ code: "40001" });
    expect(always.log.filter((sql) => sql.startsWith("BEGIN"))).toHaveLength(3);
  });
});
