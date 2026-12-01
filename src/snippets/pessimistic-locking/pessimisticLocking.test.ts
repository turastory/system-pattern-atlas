import { describe, expect, it } from "vitest";

import {
  claimNextJob,
  InsufficientFunds,
  LOCK_NOT_AVAILABLE,
  transfer,
  transferIfFree,
  type SqlClient,
} from "@/snippets/pessimistic-locking/pessimisticLocking";

/** Logs statements (first words) and answers from canned rows; `failOn` throws like node-postgres. */
function fakeClient(
  rows: (text: string) => unknown[],
  failOn: (text: string) => string | null = () => null,
) {
  const log: string[] = [];
  const client: SqlClient = {
    query: async <Row>(text: string, values: readonly unknown[] = []) => {
      const compact = text.replace(/\s+/g, " ").trim();
      log.push(values.length > 0 ? `${compact} ${JSON.stringify(values)}` : compact);
      const code = failOn(compact);
      if (code) throw Object.assign(new Error("lock not available"), { code });
      return { rows: rows(compact) as Row[] };
    },
  };
  return { client, log };
}

const accounts = (text: string) =>
  text.startsWith("SELECT id, balance")
    ? [
        { id: 1, balance: 100 },
        { id: 2, balance: 50 },
      ]
    : [];

describe("transfer", () => {
  it("locks both rows in id order before checking the balance, then writes and commits", async () => {
    const { client, log } = fakeClient(accounts);
    await transfer(client, 2, 1, 30, { lockTimeoutMs: 1500 });
    expect(log).toEqual([
      "BEGIN",
      "SET LOCAL lock_timeout = '1500ms'",
      "SELECT id, balance FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE [[2,1]]",
      "UPDATE accounts SET balance = balance - $2 WHERE id = $1 [2,30]",
      "UPDATE accounts SET balance = balance + $2 WHERE id = $1 [1,30]",
      "COMMIT",
    ]);
  });

  it("rolls back without writing when the locked balance is too low", async () => {
    const { client, log } = fakeClient(accounts);
    await expect(transfer(client, 2, 1, 80)).rejects.toBeInstanceOf(InsufficientFunds);
    expect(log.at(-1)).toBe("ROLLBACK");
    expect(log.some((line) => line.startsWith("UPDATE"))).toBe(false);
  });

  it("rolls back and rethrows 55P03 when lock_timeout runs out", async () => {
    const { client, log } = fakeClient(accounts, (text) =>
      text.includes("FOR UPDATE") ? LOCK_NOT_AVAILABLE : null,
    );
    await expect(transfer(client, 1, 2, 10)).rejects.toMatchObject({ code: "55P03" });
    expect(log.at(-1)).toBe("ROLLBACK");
  });
});

describe("transferIfFree", () => {
  it("asks with NOWAIT and returns false instead of waiting", async () => {
    const { client, log } = fakeClient(accounts, (text) =>
      text.endsWith("FOR UPDATE NOWAIT") ? LOCK_NOT_AVAILABLE : null,
    );
    await expect(transferIfFree(client, 1, 2, 10)).resolves.toBe(false);
    expect(log).toEqual([
      "BEGIN",
      "SELECT id, balance FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE NOWAIT [[1,2]]",
      "ROLLBACK",
    ]);
  });

  it("transfers when the rows are free", async () => {
    const { client, log } = fakeClient(accounts);
    await expect(transferIfFree(client, 1, 2, 10)).resolves.toBe(true);
    expect(log.at(-1)).toBe("COMMIT");
  });

  it("rethrows other errors", async () => {
    const { client } = fakeClient(accounts, (text) => (text.startsWith("UPDATE") ? "23514" : null));
    await expect(transferIfFree(client, 1, 2, 10)).rejects.toMatchObject({ code: "23514" });
  });
});

describe("claimNextJob", () => {
  const queue = (text: string) =>
    text.startsWith("SELECT id, payload") ? [{ id: 2, payload: { to: "a@example.com" } }] : [];

  it("takes the next unlocked job with SKIP LOCKED and marks it done in the same transaction", async () => {
    const { client, log } = fakeClient(queue);
    const handled: number[] = [];
    const job = await claimNextJob(client, async (next) => {
      handled.push(next.id);
    });
    expect(job?.id).toBe(2);
    expect(handled).toEqual([2]);
    expect(log).toEqual([
      "BEGIN",
      "SELECT id, payload FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED",
      "UPDATE jobs SET status = 'done' WHERE id = $1 [2]",
      "COMMIT",
    ]);
  });

  it("returns null when every queued job is locked or none is left", async () => {
    const { client, log } = fakeClient(() => []);
    await expect(claimNextJob(client, async () => {})).resolves.toBeNull();
    expect(log.at(-1)).toBe("COMMIT");
  });

  it("rolls back when the handler fails, so the job is queued again", async () => {
    const { client, log } = fakeClient(queue);
    await expect(
      claimNextJob(client, async () => {
        throw new Error("smtp down");
      }),
    ).rejects.toThrow("smtp down");
    expect(log.at(-1)).toBe("ROLLBACK");
    expect(log.some((line) => line.startsWith("UPDATE jobs"))).toBe(false);
  });
});
