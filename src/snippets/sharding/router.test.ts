import { describe, expect, it } from "vitest";

import {
  addDatabase,
  hash32,
  hashPicker,
  logicalPicker,
  mergeTop,
  rangePicker,
  roundRobin,
  ShardRouter,
  type Db,
  type Row,
} from "@/snippets/sharding/router";

/** An in-memory shard that answers by running `answer` on its rows. */
function memoryShard(rows: Row[], delayMs = 0): Db & { calls: number } {
  const shard = {
    calls: 0,
    async query(sql: string, params: readonly unknown[] = []) {
      shard.calls++;
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (sql.includes("email")) return rows.filter((row) => row.email === params[0]);
      if (sql.includes("ORDER BY"))
        return [...rows].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 2);
      return rows.filter((row) => row.id === params[0]);
    },
  };
  return shard;
}

describe("sharding router.ts", () => {
  it("matches the Go snippet on pinned keys", () => {
    expect(hash32("42")).toBe(686566589);
    expect(hashPicker(4)("1")).toBe(3);
    expect(hashPicker(5)("200001")).toBe(2);
  });

  it("sends growing ids to the last range and spreads them with a hash", () => {
    const range = rangePicker([50_001, 100_001, 150_001]);
    expect(range("1")).toBe(0);
    expect(range("50001")).toBe(1);
    expect(range("200001")).toBe(3);
    const counts = [0, 0, 0, 0];
    for (let id = 200_001; id <= 220_000; id++) counts[hashPicker(4)(String(id))]!++;
    for (const n of counts) expect(n).toBeGreaterThan(4_500);
  });

  it("moves whole logical shards to a new database", () => {
    const before = roundRobin(64, 4);
    const after = addDatabase(before);
    const moved = after.filter((db, i) => db !== before[i]);
    expect(moved).toHaveLength(12);
    expect(new Set(moved)).toEqual(new Set([4]));
    const counts = [0, 1, 2, 3, 4].map((db) => after.filter((x) => x === db).length);
    expect(counts).toEqual([13, 13, 13, 13, 12]);
    expect(logicalPicker(after)("42")).toBe(4);
  });

  it("asks one shard by key and every shard otherwise", async () => {
    const shards = [0, 1, 2, 3].map((i) => memoryShard([{ id: i, email: `u${i}@x` }]));
    const router = new ShardRouter(shards, (key) => Number(key));
    expect(await router.one("2", "SELECT * FROM users WHERE id = $1", [2])).toEqual([
      { id: 2, email: "u2@x" },
    ]);
    expect(shards.map((s) => s.calls)).toEqual([0, 0, 1, 0]);
    const lists = await router.scatter("SELECT * FROM users WHERE email = $1", ["u3@x"]);
    expect(lists.flat()).toEqual([{ id: 3, email: "u3@x" }]);
    expect(shards.map((s) => s.calls)).toEqual([1, 1, 2, 1]);
  });

  it("waits for the slowest shard and merges the top rows", async () => {
    const shards = [0, 1, 2].map((i) =>
      memoryShard(
        [1, 2, 3].map((n) => ({ id: n * 10 + i })),
        i === 1 ? 40 : 0,
      ),
    );
    const router = new ShardRouter(shards, () => 0);
    const started = performance.now();
    const lists = await router.scatter("SELECT * FROM orders ORDER BY id DESC LIMIT 2");
    expect(performance.now() - started).toBeGreaterThanOrEqual(35);
    expect(lists.flat()).toHaveLength(6);
    const top = mergeTop(lists, (a, b) => Number(b.id) - Number(a.id), 2);
    expect(top.map((row) => row.id)).toEqual([32, 31]);
  });
});
