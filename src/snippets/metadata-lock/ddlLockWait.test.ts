import { describe, expect, it } from "vitest";

import {
  alterWithShortLockWait,
  ER_LOCK_WAIT_TIMEOUT,
  isLockWaitTimeout,
  metadataLockHolders,
  type SqlConnection,
} from "@/snippets/metadata-lock/ddlLockWait";

const lockWaitTimeout = () =>
  Object.assign(new Error("Lock wait timeout exceeded; try restarting transaction"), {
    errno: ER_LOCK_WAIT_TIMEOUT,
    sqlState: "HY000",
  });

/**
 * A connection that logs each statement and makes the first `timeouts` ALTERs throw 1205, to
 * stand in for an open transaction holding the metadata lock. It has no locks; the real
 * behavior was checked on mysql:8.4.13 (research/verify/metadata-lock/verify-snippets.sh).
 */
function fakeConnection(timeouts: number, error: () => Error = lockWaitTimeout) {
  const log: string[] = [];
  let left = timeouts;
  const conn: SqlConnection = {
    query: async <T>(sql: string) => {
      log.push(sql);
      if (sql.startsWith("ALTER") && left > 0) {
        left -= 1;
        throw error();
      }
      return [[] as T, undefined];
    },
  };
  return { conn, log };
}

const noSleep = async () => undefined;

describe("alterWithShortLockWait", () => {
  it("sets a short lock_wait_timeout, retries after 1205 and restores the default", async () => {
    const { conn, log } = fakeConnection(2);
    const waits: number[] = [];
    const attempt = await alterWithShortLockWait(conn, "ALTER TABLE orders ADD COLUMN c INT", {
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    expect(attempt).toBe(3);
    expect(waits).toEqual([1000, 2000]);
    expect(log).toEqual([
      "SET SESSION lock_wait_timeout = 2",
      "ALTER TABLE orders ADD COLUMN c INT",
      "ALTER TABLE orders ADD COLUMN c INT",
      "ALTER TABLE orders ADD COLUMN c INT",
      "SET SESSION lock_wait_timeout = DEFAULT",
    ]);
  });

  it("gives up after maxAttempts and still restores the default", async () => {
    const { conn, log } = fakeConnection(10);
    await expect(
      alterWithShortLockWait(conn, "ALTER TABLE orders ADD COLUMN c INT", {
        maxAttempts: 3,
        sleep: noSleep,
      }),
    ).rejects.toMatchObject({ errno: ER_LOCK_WAIT_TIMEOUT });
    expect(log.filter((sql) => sql.startsWith("ALTER"))).toHaveLength(3);
    expect(log.at(-1)).toBe("SET SESSION lock_wait_timeout = DEFAULT");
  });

  it("does not retry other errors", async () => {
    const duplicate = () => Object.assign(new Error("Duplicate column name 'c'"), { errno: 1060 });
    const { conn, log } = fakeConnection(1, duplicate);
    await expect(
      alterWithShortLockWait(conn, "ALTER TABLE orders ADD COLUMN c INT", { sleep: noSleep }),
    ).rejects.toMatchObject({ errno: 1060 });
    expect(log.filter((sql) => sql.startsWith("ALTER"))).toHaveLength(1);
  });

  it("rejects a timeout MySQL would not accept", async () => {
    const { conn } = fakeConnection(0);
    await expect(
      alterWithShortLockWait(conn, "ALTER TABLE t ADD COLUMN c INT", { lockWaitTimeoutSeconds: 0 }),
    ).rejects.toBeInstanceOf(RangeError);
  });

  it("recognizes ER_LOCK_WAIT_TIMEOUT only", () => {
    expect(isLockWaitTimeout(lockWaitTimeout())).toBe(true);
    expect(isLockWaitTimeout(Object.assign(new Error("deadlock"), { errno: 1213 }))).toBe(false);
    expect(isLockWaitTimeout(null)).toBe(false);
  });
});

describe("metadataLockHolders", () => {
  it("passes schema and table as values and maps the rows", async () => {
    const seen: { sql: string; values?: readonly unknown[] }[] = [];
    const conn: SqlConnection = {
      query: async <T>(sql: string, values?: readonly unknown[]) => {
        seen.push({ sql, values });
        return [
          [{ processlist_id: 11, lock_type: "SHARED_READ", trx_seconds: 42 }] as T,
          undefined,
        ];
      },
    };
    expect(await metadataLockHolders(conn, "atlas", "orders")).toEqual([
      { processlistId: 11, lockType: "SHARED_READ", trxSeconds: 42 },
    ]);
    expect(seen[0]?.values).toEqual(["atlas", "orders"]);
    expect(seen[0]?.sql).toContain("performance_schema.metadata_locks");
  });
});
