import { describe, expect, it } from "vitest";

import {
  assertNoDirtyReads,
  readCommittedStock,
  sessionIsolation,
  type MysqlConnection,
} from "@/snippets/dirty-read/dirtyRead";

/**
 * A connection that answers the snippet's statements and logs them. It has no locks or
 * versions; it checks which statements the snippet sends, in which order.
 */
function fakeConnection(level = "REPEATABLE-READ", stock: number | null = 1, fail = false) {
  const log: string[] = [];
  const connection: MysqlConnection = {
    query: async (sql) => {
      log.push(sql);
      if (sql.startsWith("SELECT @@transaction_isolation")) return [[{ level }], []];
      if (sql.startsWith("SELECT stock")) {
        if (fail) throw new Error("boom");
        return [stock === null ? [] : [{ stock }], []];
      }
      return [{ affectedRows: 0 }, undefined];
    },
  };
  return { connection, log };
}

describe("sessionIsolation and assertNoDirtyReads", () => {
  it("reads @@transaction_isolation", async () => {
    await expect(sessionIsolation(fakeConnection("READ-COMMITTED").connection)).resolves.toBe(
      "READ-COMMITTED",
    );
  });

  it("rejects READ-UNCOMMITTED and accepts the other levels", async () => {
    await expect(assertNoDirtyReads(fakeConnection("READ-UNCOMMITTED").connection)).rejects.toThrow(
      "READ-UNCOMMITTED",
    );
    for (const level of ["READ-COMMITTED", "REPEATABLE-READ", "SERIALIZABLE"]) {
      await expect(assertNoDirtyReads(fakeConnection(level).connection)).resolves.toBeUndefined();
    }
  });
});

describe("readCommittedStock", () => {
  it("sets READ COMMITTED for the next transaction only, then reads in a read-only transaction", async () => {
    const { connection, log } = fakeConnection();
    await expect(readCommittedStock(connection, 1)).resolves.toBe(1);
    expect(log).toEqual([
      "SET TRANSACTION ISOLATION LEVEL READ COMMITTED",
      "START TRANSACTION READ ONLY",
      "SELECT stock FROM products WHERE id = ?",
      "COMMIT",
    ]);
  });

  it("returns null for a missing product", async () => {
    await expect(
      readCommittedStock(fakeConnection("REPEATABLE-READ", null).connection, 9),
    ).resolves.toBeNull();
  });

  it("rolls back when the read fails", async () => {
    const { connection, log } = fakeConnection("REPEATABLE-READ", 1, true);
    await expect(readCommittedStock(connection, 1)).rejects.toThrow("boom");
    expect(log.at(-1)).toBe("ROLLBACK");
  });
});
