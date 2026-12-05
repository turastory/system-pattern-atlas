import { describe, expect, it } from "vitest";

import {
  coalesce,
  drain,
  WriteBehindBuffer,
  writeDurably,
  type BatchStore,
  type DurableQueue,
  type QueueEntry,
  type Row,
} from "@/snippets/write-behind/writeBehind";

/** A table that keeps the higher version, like UPSERT_MANY_SQL. */
function memoryStore(): BatchStore & { rows: Map<string, Row>; batches: number; failing: boolean } {
  const rows = new Map<string, Row>();
  return {
    rows,
    batches: 0,
    failing: false,
    async upsertMany(batch) {
      if (this.failing) throw new Error("db down");
      this.batches++;
      for (const row of batch) {
        const seen = rows.get(row.key);
        if (!seen || seen.version < row.version) rows.set(row.key, row);
      }
    },
  };
}

function memoryCache() {
  const values = new Map<string, string>();
  return {
    values,
    async set(key: string, value: string) {
      values.set(key, value);
    },
  };
}

/** A stream with one consumer group and one consumer. */
function memoryQueue(cache: ReturnType<typeof memoryCache>) {
  const entries: QueueEntry[] = [];
  let delivered = 0;
  const pending = new Set<string>();
  const queue: DurableQueue & { pending: Set<string>; entries: QueueEntry[] } = {
    pending,
    entries,
    async append(row) {
      await cache.set(row.key, row.value);
      entries.push({ id: String(entries.length + 1), row });
    },
    async readPending(count) {
      return entries.filter((entry) => pending.has(entry.id)).slice(0, count);
    },
    async readNew(count) {
      const fresh = entries.slice(delivered, delivered + count);
      delivered += fresh.length;
      for (const entry of fresh) pending.add(entry.id);
      return fresh;
    },
    async ack(ids) {
      for (const id of ids) pending.delete(id);
    },
  };
  return queue;
}

describe("coalesce", () => {
  it("keeps the highest version of each key", () => {
    expect(
      coalesce([
        { key: "a", value: "1", version: 1 },
        { key: "b", value: "2", version: 2 },
        { key: "a", value: "3", version: 3 },
        { key: "a", value: "old", version: 0 },
      ]),
    ).toEqual([
      { key: "a", value: "3", version: 3 },
      { key: "b", value: "2", version: 2 },
    ]);
  });
});

describe("WriteBehindBuffer", () => {
  it("acknowledges after the cache write and flushes each key once", async () => {
    const store = memoryStore();
    const cache = memoryCache();
    const buffer = new WriteBehindBuffer(store, cache);
    for (let i = 1; i <= 20; i++) await buffer.write(`k${i % 5}`, `v${i}`, i);
    expect(cache.values.get("k0")).toBe("v20");
    expect(store.rows.size).toBe(0);
    expect(buffer.size).toBe(5);
    expect(await buffer.flush()).toBe(5);
    expect(store.batches).toBe(1);
    expect(store.rows.get("k0")?.value).toBe("v20");
    expect(await buffer.flush()).toBe(0);
  });

  it("puts a failed batch back unless a newer write came in", async () => {
    const store = memoryStore();
    const buffer = new WriteBehindBuffer(store, memoryCache());
    await buffer.write("a", "1", 1);
    await buffer.write("b", "1", 2);
    store.failing = true;
    await expect(buffer.flush()).rejects.toThrow("db down");
    expect(buffer.size).toBe(2);
    store.failing = false;
    await buffer.flush();
    expect(store.rows.get("a")?.version).toBe(1);
  });

  it("splits a flush at maxBatch", async () => {
    const store = memoryStore();
    const buffer = new WriteBehindBuffer(store, memoryCache(), 2);
    for (let i = 1; i <= 5; i++) await buffer.write(`k${i}`, "v", i);
    expect(await buffer.flush()).toBe(2);
    expect(buffer.size).toBe(3);
  });
});

describe("durable queue", () => {
  it("reads pending entries again after a flusher dies before XACK", async () => {
    const cache = memoryCache();
    const queue = memoryQueue(cache);
    const store = memoryStore();
    for (let i = 1; i <= 6; i++)
      await writeDurably(queue, { key: `k${i % 3}`, value: `v${i}`, version: i });
    // A flusher reads the entries and dies before committing.
    await queue.readNew(100);
    expect(queue.pending.size).toBe(6);
    const result = await drain(queue, store);
    expect(result).toEqual({ entries: 6, rows: 3, pending: true });
    expect(queue.pending.size).toBe(0);
    expect(store.rows.get("k0")?.value).toBe("v6");
  });

  it("ignores a repeated entry for a version already written", async () => {
    const queue = memoryQueue(memoryCache());
    const store = memoryStore();
    await writeDurably(queue, { key: "a", value: "v2", version: 2 });
    await drain(queue, store);
    await writeDurably(queue, { key: "a", value: "v1", version: 1 });
    await writeDurably(queue, { key: "a", value: "v2", version: 2 });
    await drain(queue, store);
    expect(store.rows.get("a")).toEqual({ key: "a", value: "v2", version: 2 });
    expect(await drain(queue, store)).toEqual({ entries: 0, rows: 0, pending: false });
  });
});
