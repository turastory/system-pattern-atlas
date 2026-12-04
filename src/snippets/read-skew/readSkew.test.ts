import { describe, expect, it } from "vitest";

import {
  readBalances,
  SNAPSHOT_BEGIN,
  totalBalance,
  type SqlClient,
} from "@/snippets/read-skew/readSkew";

/** Records every statement; SELECTs return the balance `balances` holds when they run. */
function fakeClient(balances: Record<string, number>, failOn?: string) {
  const log: string[] = [];
  const client: SqlClient = {
    query: async <Row>(text: string, values?: readonly unknown[]) => {
      log.push(text);
      if (failOn && text.startsWith(failOn)) throw new Error("boom");
      if (text.startsWith("SELECT balance")) {
        const id = String(values?.[0]);
        return { rows: (id in balances ? [{ balance: balances[id] }] : []) as Row[] };
      }
      if (text.startsWith("SELECT sum")) {
        const ids = values?.[0] as string[];
        const total = ids.reduce((sum, id) => sum + (balances[id] ?? 0), 0);
        return { rows: [{ total }] as Row[] };
      }
      return { rows: [] as Row[] };
    },
  };
  return { client, log };
}

describe("readBalances", () => {
  it("reads every account inside one read-only REPEATABLE READ transaction", async () => {
    const { client, log } = fakeClient({ x: 50, y: 50 });
    await expect(readBalances(client, ["x", "y"])).resolves.toEqual({ x: 50, y: 50 });
    expect(log).toEqual([
      SNAPSHOT_BEGIN,
      "SELECT balance FROM accounts WHERE id = $1",
      "SELECT balance FROM accounts WHERE id = $1",
      "COMMIT",
    ]);
    expect(SNAPSHOT_BEGIN).toBe("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  });

  it("rolls back and rethrows when a read fails or an account is missing", async () => {
    const failing = fakeClient({ x: 50, y: 50 }, "SELECT");
    await expect(readBalances(failing.client, ["x"])).rejects.toThrow("boom");
    expect(failing.log.at(-1)).toBe("ROLLBACK");

    const missing = fakeClient({ x: 50 });
    await expect(readBalances(missing.client, ["x", "z"])).rejects.toThrow("no account z");
    expect(missing.log.at(-1)).toBe("ROLLBACK");
  });
});

describe("totalBalance", () => {
  it("sums in one statement without opening a transaction", async () => {
    const { client, log } = fakeClient({ x: 40, y: 60 });
    await expect(totalBalance(client, ["x", "y"])).resolves.toBe(100);
    expect(log).toEqual(["SELECT sum(balance)::int AS total FROM accounts WHERE id = ANY($1)"]);
  });
});
