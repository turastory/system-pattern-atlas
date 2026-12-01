import { describe, expect, it } from "vitest";

import {
  applyIfVersion,
  ConflictError,
  retryDelayMs,
  updateDocument,
  type SqlClient,
} from "@/snippets/optimistic-locking/optimisticLocking";

describe("applyIfVersion", () => {
  it("writes and bumps the version when the expected version is current", () => {
    expect(applyIfVersion({ value: 10, version: 3 }, 3, (v) => v + 1)).toEqual({
      value: 11,
      version: 4,
    });
  });

  it("refuses when another writer moved the version", () => {
    expect(applyIfVersion({ value: 10, version: 4 }, 3, (v) => v + 1)).toBeNull();
  });
});

describe("retryDelayMs", () => {
  it("draws from [0, base * 2^(failures-1)) capped at maxDelayMs", () => {
    const opts = { baseDelayMs: 50, maxDelayMs: 300 };
    expect(retryDelayMs(1, opts, () => 0.999)).toBe(49);
    expect(retryDelayMs(3, opts, () => 0.5)).toBe(100);
    expect(retryDelayMs(6, opts, () => 0.999)).toBe(299);
    expect(retryDelayMs(6, opts, () => 0)).toBe(0);
  });
});

/** A documents table with one row; `beforeUpdate` can slip in another writer's commit. */
function fakeDb(
  beforeUpdate: (row: { body: string; version: number }, n: number) => void = () => {},
) {
  const row = { body: JSON.stringify({ tags: ["a"] }), version: 3 };
  const log: string[] = [];
  let updates = 0;
  const client: SqlClient = {
    query: async <R>(text: string, values: readonly unknown[] = []) => {
      log.push(text.split(" ")[0] ?? "");
      if (text.startsWith("SELECT")) {
        return { rows: [{ body: JSON.parse(row.body), version: row.version }] as R[], rowCount: 1 };
      }
      beforeUpdate(row, (updates += 1));
      if (values[2] !== row.version) return { rows: [], rowCount: 0 };
      row.body = String(values[1]);
      row.version += 1;
      return { rows: [], rowCount: 1 };
    },
  };
  return { client, log, row };
}

const addTag = (tag: string) => (body: { tags: string[] }) => ({ tags: [...body.tags, tag] });

describe("updateDocument", () => {
  it("writes once when nobody else wrote in between", async () => {
    const { client, log, row } = fakeDb();
    await expect(updateDocument(client, 1, addTag("b"))).resolves.toBe(4);
    expect(log).toEqual(["SELECT", "UPDATE"]);
    expect(JSON.parse(row.body)).toEqual({ tags: ["a", "b"] });
  });

  it("re-reads after 0 affected rows, so the other writer's change is kept", async () => {
    const { client, log, row } = fakeDb((current, n) => {
      if (n === 1) {
        current.body = JSON.stringify({ tags: ["a", "x"] });
        current.version += 1;
      }
    });
    const sleeps: number[] = [];
    await updateDocument(client, 1, addTag("b"), {
      baseDelayMs: 40,
      random: () => 0.5,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    expect(log).toEqual(["SELECT", "UPDATE", "SELECT", "UPDATE"]);
    expect(sleeps).toEqual([20]);
    expect(JSON.parse(row.body)).toEqual({ tags: ["a", "x", "b"] });
    expect(row.version).toBe(5);
  });

  it("gives up with ConflictError after maxAttempts", async () => {
    const { client, log } = fakeDb((current) => {
      current.version += 1;
    });
    const error = await updateDocument(client, 1, addTag("b"), {
      maxAttempts: 3,
      sleep: async () => {},
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).attempts).toBe(3);
    expect(log.filter((entry) => entry === "UPDATE")).toHaveLength(3);
  });
});
