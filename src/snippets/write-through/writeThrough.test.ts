import { describe, expect, it } from "vitest";

import {
  readCached,
  writeThrough,
  type Cache,
  type Store,
} from "@/snippets/write-through/writeThrough";

function memoryStore(): Store & { rows: Map<string, string>; failing: boolean } {
  const rows = new Map<string, string>();
  return {
    rows,
    failing: false,
    async upsert(key, value) {
      if (this.failing) throw new Error("db down");
      rows.set(key, value);
    },
    async read(key) {
      return rows.get(key);
    },
  };
}

function memoryCache(): Cache & {
  values: Map<string, string>;
  ttls: Map<string, number | undefined>;
  setFails: boolean;
  delFails: boolean;
} {
  const values = new Map<string, string>();
  const ttls = new Map<string, number | undefined>();
  return {
    values,
    ttls,
    setFails: false,
    delFails: false,
    async set(key, value, ttlMs) {
      if (this.setFails) throw new Error("OOM command not allowed");
      values.set(key, value);
      ttls.set(key, ttlMs);
    },
    async get(key) {
      return values.get(key);
    },
    async del(key) {
      if (this.delFails) throw new Error("timeout");
      values.delete(key);
    },
  };
}

describe("writeThrough", () => {
  it("writes the database, then the cache with the TTL", async () => {
    const store = memoryStore();
    const cache = memoryCache();
    expect(await writeThrough(store, cache, "k1", "v1", { ttlMs: 1000 })).toBe("set");
    expect(store.rows.get("k1")).toBe("v1");
    expect(cache.values.get("k1")).toBe("v1");
    expect(cache.ttls.get("k1")).toBe(1000);
  });

  it("leaves the cache alone when the database write fails", async () => {
    const store = memoryStore();
    const cache = memoryCache();
    cache.values.set("k1", "v0");
    store.failing = true;
    await expect(writeThrough(store, cache, "k1", "v1")).rejects.toThrow("db down");
    expect(cache.values.get("k1")).toBe("v0");
  });

  it("deletes the key when the cache write fails, by default", async () => {
    const store = memoryStore();
    const cache = memoryCache();
    cache.values.set("k1", "v0");
    cache.setFails = true;
    expect(await writeThrough(store, cache, "k1", "v1")).toBe("deleted");
    expect(cache.values.has("k1")).toBe(false);
    expect(await readCached(store, cache, "k1")).toBe("v1");
  });

  it("keeps the stale value when told to, or when the delete fails too", async () => {
    const store = memoryStore();
    const cache = memoryCache();
    cache.values.set("k1", "v0");
    cache.setFails = true;
    expect(await writeThrough(store, cache, "k1", "v1", { onCacheFailure: "keep" })).toBe("stale");
    expect(await readCached(store, cache, "k1")).toBe("v0");
    cache.delFails = true;
    expect(await writeThrough(store, cache, "k1", "v2")).toBe("stale");
  });
});

describe("readCached", () => {
  it("fills the cache from the database on a miss and serves hits from the cache", async () => {
    const store = memoryStore();
    const cache = memoryCache();
    store.rows.set("k1", "v1");
    expect(await readCached(store, cache, "k1", 500)).toBe("v1");
    expect(cache.ttls.get("k1")).toBe(500);
    store.rows.set("k1", "other");
    expect(await readCached(store, cache, "k1", 500)).toBe("v1");
    expect(await readCached(store, cache, "missing")).toBeUndefined();
  });
});
