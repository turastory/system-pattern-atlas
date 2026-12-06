import { describe, expect, it } from "vitest";

import {
  LEASE_SET_SCRIPT,
  leaseKey,
  readAside,
  readWithLease,
  writeThenInvalidate,
  type CacheCommands,
} from "@/snippets/cache-aside/cacheAside";

/** Redis in memory without expiry; lease-set.lua is run by hand. */
class FakeRedis implements CacheCommands {
  readonly keys = new Map<string, string>();
  get(key: string) {
    return Promise.resolve(this.keys.get(key) ?? null);
  }
  setPx(key: string, value: string) {
    this.keys.set(key, value);
    return Promise.resolve();
  }
  setNxPx(key: string, value: string) {
    if (this.keys.has(key)) return Promise.resolve(false);
    this.keys.set(key, value);
    return Promise.resolve(true);
  }
  del(...keys: string[]) {
    return Promise.resolve(keys.filter((key) => this.keys.delete(key)).length);
  }
  evalInt(script: string, keys: readonly string[], args: readonly string[]) {
    expect(script).toBe(LEASE_SET_SCRIPT);
    const [key = "", lease = ""] = keys;
    const [token, value = ""] = args;
    if (this.keys.get(lease) !== token) return Promise.resolve(0);
    this.keys.set(key, value);
    this.keys.delete(lease);
    return Promise.resolve(1);
  }
}

function database(price: string) {
  const db = { price, loads: 0 };
  return {
    db,
    load: async () => {
      db.loads += 1;
      return db.price;
    },
  };
}

describe("cache-aside", () => {
  it("loads on the first read and hits after it", async () => {
    const redis = new FakeRedis();
    const { db, load } = database("1007");
    expect(await readAside(redis, "product:7", load, 60000)).toEqual({ value: "1007", hit: false });
    expect(await readAside(redis, "product:7", load, 60000)).toEqual({ value: "1007", hit: true });
    expect(db.loads).toBe(1);
  });

  it("updates the database before deleting the key and its lease", async () => {
    const redis = new FakeRedis();
    const { db, load } = database("1007");
    await readAside(redis, "product:7", load, 60000);
    const order: string[] = [];
    const deleted = await writeThenInvalidate(redis, "product:7", async () => {
      order.push(`update with ${redis.keys.get("product:7") ?? "nothing"} cached`);
      db.price = "1107";
    });
    expect(order).toEqual(["update with 1007 cached"]);
    expect(deleted).toBe(1);
    expect((await readAside(redis, "product:7", load, 60000)).value).toBe("1107");
  });

  it("caches the old value when the reader's SET comes after the write (stale set)", async () => {
    const redis = new FakeRedis();
    const { db, load } = database("1007");
    let resume!: () => void;
    const held = new Promise<void>((resolve) => (resume = resolve));
    const reading = readAside(
      redis,
      "product:7",
      async () => {
        const value = await load();
        await held;
        return value;
      },
      60000,
    );
    await Promise.resolve();
    await writeThenInvalidate(redis, "product:7", async () => {
      db.price = "1107";
    });
    resume();
    await reading;
    expect(redis.keys.get("product:7")).toBe("1007");
  });

  it("refuses that late SET with a lease, and the waiting reader caches the new value", async () => {
    const redis = new FakeRedis();
    const { db, load } = database("1007");
    let resume!: () => void;
    const held = new Promise<void>((resolve) => (resume = resolve));
    const options = { ttlMs: 60000, leaseMs: 2000, retryMs: 0, maxRetries: 50 };
    let tokens = 0;
    const token = () => `t${(tokens += 1)}`;
    const r1 = readWithLease(
      redis,
      "product:7",
      async () => {
        const value = await load();
        await held;
        return value;
      },
      { ...options, token },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(redis.keys.get(leaseKey("product:7"))).toBe("t1");
    const r2 = readWithLease(redis, "product:7", load, {
      ...options,
      token,
      sleep: () => new Promise((resolve) => setTimeout(resolve, 0)),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    await writeThenInvalidate(redis, "product:7", async () => {
      db.price = "1107";
    });
    const second = await r2;
    resume();
    const first = await r1;
    expect(first).toMatchObject({ value: "1007", loaded: true, stored: false });
    expect(second).toMatchObject({ value: "1107", loaded: true, stored: true });
    expect(second.waits).toBeGreaterThan(0);
    expect(redis.keys.get("product:7")).toBe("1107");
  });

  it("lets one of many concurrent readers load a cold key", async () => {
    const redis = new FakeRedis();
    const { db, load } = database("1007");
    const sleep = () => new Promise<void>((resolve) => setTimeout(resolve, 1));
    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        readWithLease(redis, "product:7", load, {
          ttlMs: 60000,
          leaseMs: 2000,
          retryMs: 1,
          maxRetries: 100,
          sleep,
        }),
      ),
    );
    expect(db.loads).toBe(1);
    expect(results.filter((result) => result.loaded)).toHaveLength(1);
    expect(new Set(results.map((result) => result.value))).toEqual(new Set(["1007"]));
  });
});
