import { describe, expect, it } from "vitest";

import { LoadingCache } from "@/snippets/read-through/readThrough";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function source(price: string) {
  const db = { price, loads: 0, fail: false };
  const load = async () => {
    db.loads += 1;
    await tick();
    if (db.fail) throw new Error("database down");
    return db.price;
  };
  return { db, load };
}

describe("read-through LoadingCache", () => {
  it("loads on a miss and hits after it", async () => {
    const { db, load } = source("1007");
    const cache = new LoadingCache(load, { expireAfterWriteMs: 60000 });
    expect(await cache.getWithOutcome("product:7")).toEqual({ value: "1007", outcome: "miss" });
    expect(await cache.getWithOutcome("product:7")).toEqual({ value: "1007", outcome: "hit" });
    expect(db.loads).toBe(1);
  });

  it("joins concurrent misses to one load, or loads per miss with coalesce off", async () => {
    for (const coalesce of [true, false]) {
      const { db, load } = source("1007");
      const cache = new LoadingCache(load, { expireAfterWriteMs: 60000, coalesce });
      const results = await Promise.all(
        Array.from({ length: 50 }, () => cache.getWithOutcome("product:7")),
      );
      expect(db.loads).toBe(coalesce ? 1 : 50);
      expect(results.filter((result) => result.outcome === "joined")).toHaveLength(
        coalesce ? 49 : 0,
      );
    }
  });

  it("gives every waiter the error of a failed load and stores nothing", async () => {
    const { db, load } = source("1007");
    db.fail = true;
    const cache = new LoadingCache(load, { expireAfterWriteMs: 60000 });
    const results = await Promise.allSettled([cache.get("product:7"), cache.get("product:7")]);
    expect(results.map((result) => result.status)).toEqual(["rejected", "rejected"]);
    db.fail = false;
    expect(await cache.get("product:7")).toBe("1007");
    expect(db.loads).toBe(2);
  });

  it("keeps a value changed in the database until it expires", async () => {
    const clock = { now: 0 };
    const { db, load } = source("1007");
    const cache = new LoadingCache(load, { expireAfterWriteMs: 2000, now: () => clock.now });
    await cache.get("product:7");
    db.price = "1107";
    clock.now = 1999;
    expect(await cache.get("product:7")).toBe("1007");
    clock.now = 2000;
    expect(await cache.getWithOutcome("product:7")).toEqual({ value: "1107", outcome: "miss" });
  });

  it("refreshes ahead: returns the current value and reloads behind it", async () => {
    const clock = { now: 0 };
    const { db, load } = source("1007");
    const cache = new LoadingCache(load, {
      expireAfterWriteMs: 3000,
      refreshAfterWriteMs: 1000,
      now: () => clock.now,
    });
    await cache.get("product:7");
    db.price = "1107";
    clock.now = 1100;
    expect(await cache.getWithOutcome("product:7")).toEqual({ value: "1007", outcome: "refresh" });
    await tick();
    await tick();
    expect(await cache.getWithOutcome("product:7")).toEqual({ value: "1107", outcome: "hit" });
    expect(db.loads).toBe(2);
  });

  it("keeps the old value when a refresh fails", async () => {
    const clock = { now: 0 };
    const { db, load } = source("1007");
    const cache = new LoadingCache(load, {
      expireAfterWriteMs: 3000,
      refreshAfterWriteMs: 1000,
      now: () => clock.now,
    });
    await cache.get("product:7");
    db.fail = true;
    clock.now = 1500;
    await cache.get("product:7");
    await tick();
    await tick();
    expect(await cache.get("product:7")).toBe("1007");
  });
});
