import { describe, expect, it } from "vitest";

import {
  ER_LOCK_DEADLOCK,
  inTransactionWithRetry,
  InsufficientFunds,
  isDeadlock,
  transfer,
  type SqlConnection,
} from "@/snippets/deadlock/deadlock";

const deadlockError = () =>
  Object.assign(new Error("Deadlock found when trying to get lock; try restarting transaction"), {
    errno: ER_LOCK_DEADLOCK,
    sqlState: "40001",
  });

/**
 * A connection over an accounts map that logs each statement. `failOn` makes the n-th statement
 * that starts with a prefix throw, to stand in for InnoDB choosing this transaction as the
 * deadlock victim. It has no locks; the real behavior was checked on mysql:8.4.13
 * (research/verify/deadlock/verify-snippets.sh).
 */
function fakeConnection(failOn?: { prefix: string; times: number; error?: () => Error }) {
  const balances = new Map([
    [1, 100],
    [2, 100],
  ]);
  const log: string[] = [];
  let failures = 0;
  const conn: SqlConnection = {
    query: async <T>(sql: string, values: readonly unknown[] = []) => {
      log.push(values.length ? `${sql.split(" ").slice(0, 2).join(" ")} ${values.join(",")}` : sql);
      if (failOn && sql.startsWith(failOn.prefix) && failures < failOn.times) {
        failures += 1;
        throw (failOn.error ?? deadlockError)();
      }
      if (sql.startsWith("SELECT balance")) {
        const balance = balances.get(values[0] as number);
        return [(balance === undefined ? [] : [{ balance }]) as T, undefined];
      }
      if (sql.startsWith("UPDATE accounts")) {
        const [amount, id] = values as [number, number];
        const sign = sql.includes("balance - ?") ? -1 : 1;
        balances.set(id, (balances.get(id) ?? 0) + sign * amount);
      }
      return [{} as T, undefined];
    },
  };
  return { conn, log, balances };
}

const noWait = { sleep: async () => undefined };

describe("isDeadlock", () => {
  it("matches errno 1213 only", () => {
    expect(isDeadlock(deadlockError())).toBe(true);
    expect(isDeadlock(Object.assign(new Error("Lock wait timeout"), { errno: 1205 }))).toBe(false);
    expect(isDeadlock(null)).toBe(false);
  });
});

describe("inTransactionWithRetry", () => {
  it("runs the whole transaction again after a deadlock", async () => {
    const { conn, log } = fakeConnection({ prefix: "UPDATE", times: 1 });
    let runs = 0;
    await inTransactionWithRetry(
      conn,
      async (tx) => {
        runs += 1;
        await tx.query("UPDATE accounts SET balance = balance - ? WHERE id = ?", [10, 1]);
      },
      noWait,
    );
    expect(runs).toBe(2);
    expect(log).toEqual([
      "START TRANSACTION",
      "UPDATE accounts 10,1",
      "ROLLBACK",
      "START TRANSACTION",
      "UPDATE accounts 10,1",
      "COMMIT",
    ]);
  });

  it("waits with the backoff before each new attempt and gives up after maxAttempts", async () => {
    const { conn } = fakeConnection({ prefix: "UPDATE", times: 10 });
    const waits: number[] = [];
    await expect(
      inTransactionWithRetry(conn, (tx) => tx.query("UPDATE accounts", [1]), {
        maxAttempts: 3,
        backoffMs: (attempt) => attempt * 10,
        sleep: async (ms) => {
          waits.push(ms);
        },
      }),
    ).rejects.toThrow("Deadlock found");
    expect(waits).toEqual([20, 30]);
  });

  it("does not retry a lock wait timeout or any other error", async () => {
    const timeout = () => Object.assign(new Error("Lock wait timeout exceeded"), { errno: 1205 });
    const { conn, log } = fakeConnection({ prefix: "UPDATE", times: 1, error: timeout });
    await expect(
      inTransactionWithRetry(conn, (tx) => tx.query("UPDATE accounts", [1]), noWait),
    ).rejects.toThrow("Lock wait timeout");
    expect(log.filter((line) => line === "START TRANSACTION")).toHaveLength(1);
    expect(log.at(-1)).toBe("ROLLBACK");
  });
});

describe("transfer", () => {
  it("locks both rows in ascending id order, whatever the direction", async () => {
    const { conn, log, balances } = fakeConnection();
    await transfer(conn, 2, 1, 30);
    expect(log).toEqual([
      "START TRANSACTION",
      "SELECT balance 1",
      "SELECT balance 2",
      "UPDATE accounts 30,2",
      "UPDATE accounts 30,1",
      "COMMIT",
    ]);
    expect([...balances]).toEqual([
      [1, 130],
      [2, 70],
    ]);
  });

  it("rejects an overdraft without changing anything", async () => {
    const { conn, log, balances } = fakeConnection();
    await expect(transfer(conn, 1, 2, 500)).rejects.toBeInstanceOf(InsufficientFunds);
    expect(log.at(-1)).toBe("ROLLBACK");
    expect(balances.get(1)).toBe(100);
  });
});
