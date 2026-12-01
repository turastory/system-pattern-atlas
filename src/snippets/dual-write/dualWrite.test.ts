import { describe, expect, it } from "vitest";

import {
  acceptsExternalVersion,
  applyChangeRecord,
  MemoryIndex,
  updatePriceDualWrite,
  updatePriceVersioned,
  type IndexResult,
  type ProductDatabase,
  type ProductDoc,
  type SearchIndex,
} from "@/snippets/dual-write/dualWrite";

/** A products table with one row; every committed update bumps the version. */
class FakeDatabase implements ProductDatabase {
  price = 90;
  version = 1;
  failNext = false;

  updatePrice(_id: number, price: number): Promise<number> {
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error("deadlock: rolled back"));
    }
    this.price = price;
    this.version += 1;
    return Promise.resolve(this.version);
  }
}

/** Holds index writes until the test releases them, to reorder them like a slow network. */
class HeldIndex implements SearchIndex {
  readonly held: (() => void)[] = [];
  constructor(readonly target: MemoryIndex) {}

  put(doc: ProductDoc, externalVersion?: number): Promise<IndexResult> {
    return new Promise((resolve) => {
      this.held.push(() => resolve(this.target.write(doc.id, doc, externalVersion)));
    });
  }

  delete(id: number, externalVersion?: number): Promise<IndexResult> {
    return new Promise((resolve) => {
      this.held.push(() => resolve(this.target.write(id, null, externalVersion)));
    });
  }
}

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("acceptsExternalVersion", () => {
  it("applies only a strictly higher version, or the first one", () => {
    expect(acceptsExternalVersion(undefined, 0)).toBe(true);
    expect(acceptsExternalVersion(2, 3)).toBe(true);
    expect(acceptsExternalVersion(3, 3)).toBe(false);
    expect(acceptsExternalVersion(3, 2)).toBe(false);
  });
});

describe("updatePriceDualWrite", () => {
  it("keeps the older price in the index when the index writes arrive reordered", async () => {
    const db = new FakeDatabase();
    const index = new MemoryIndex();
    const slow = new HeldIndex(index);
    const a = updatePriceDualWrite(db, slow, 42, 100);
    await settle();
    const b = updatePriceDualWrite(db, slow, 42, 120);
    await settle();
    // Commit order is A then B; release B's index write first.
    slow.held[1]?.();
    slow.held[0]?.();
    await Promise.all([a, b]);
    expect(db.price).toBe(120);
    expect(index.get(42).doc?.price).toBe(100);
  });

  it("leaves the index behind when the second write never happens", async () => {
    const db = new FakeDatabase();
    const index = new MemoryIndex();
    await updatePriceDualWrite(db, index, 42, 100);
    const crashing: SearchIndex = {
      put: () => Promise.reject(new Error("process killed")),
      delete: () => Promise.reject(new Error("process killed")),
    };
    await expect(updatePriceDualWrite(db, crashing, 42, 120)).rejects.toThrow("process killed");
    expect(db.price).toBe(120);
    expect(index.get(42).doc?.price).toBe(100);
  });

  it("writes nothing to the index when the transaction rolls back first", async () => {
    const db = new FakeDatabase();
    const index = new MemoryIndex();
    db.failNext = true;
    await expect(updatePriceDualWrite(db, index, 42, 120)).rejects.toThrow("rolled back");
    expect(index.get(42).doc).toBeNull();
  });
});

describe("updatePriceVersioned", () => {
  it("rejects the late, older write, so the index ends on the committed price", async () => {
    const db = new FakeDatabase();
    const index = new MemoryIndex();
    const slow = new HeldIndex(index);
    const a = updatePriceVersioned(db, slow, 42, 100);
    await settle();
    const b = updatePriceVersioned(db, slow, 42, 120);
    await settle();
    slow.held[1]?.();
    slow.held[0]?.();
    expect(await Promise.all([a, b])).toEqual(["conflict", "applied"]);
    expect(index.get(42)).toEqual({ doc: { id: 42, price: 120 }, version: 3 });
  });
});

describe("applyChangeRecord", () => {
  it("indexes the log in order and skips redelivered records", async () => {
    const index = new MemoryIndex();
    const records = [
      { key: 42, value: { id: 42, price: 100 }, offset: 7 },
      { key: 42, value: { id: 42, price: 120 }, offset: 9 },
    ];
    for (const record of records) await applyChangeRecord(index, record);
    // The connector restarts and sends offset 7 again.
    expect(await applyChangeRecord(index, records[0]!)).toBe("conflict");
    expect(index.get(42)).toEqual({ doc: { id: 42, price: 120 }, version: 9 });
  });

  it("deletes on a tombstone and doesn't let an older record bring the document back", async () => {
    const index = new MemoryIndex();
    await applyChangeRecord(index, { key: 42, value: { id: 42, price: 120 }, offset: 9 });
    await applyChangeRecord(index, { key: 42, value: null, offset: 11 });
    expect(
      await applyChangeRecord(index, { key: 42, value: { id: 42, price: 120 }, offset: 9 }),
    ).toBe("conflict");
    expect(index.get(42).doc).toBeNull();
  });
});
