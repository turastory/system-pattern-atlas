import { describe, expect, it } from "vitest";

import { FencedStore, LeaseLock } from "@/snippets/split-brain/fencing";

describe("split-brain fencing", () => {
  it("grants the lock to a second holder only after the lease, with a larger token", () => {
    const lock = new LeaseLock(2000, 32);
    const a = lock.acquire("A", 0)!;
    expect(a.token).toBe(33);
    expect(lock.acquire("B", 1999)).toBeUndefined();
    const b = lock.acquire("B", 2000)!;
    expect(b.token).toBeGreaterThan(a.token);
    expect(() => new LeaseLock(0)).toThrow(RangeError);
  });

  it("refuses the write of a holder that comes back after a pause", () => {
    const lock = new LeaseLock(2000);
    const store = new FencedStore<string>();
    const a = lock.acquire("A", 0)!;
    // A checks its lease here, then stops for 5 s.
    const b = lock.acquire("B", 2430)!;
    expect(store.write("doc", b.token, "B")).toBe("applied");
    expect(store.write("doc", a.token, "A")).toBe("stale");
    expect(store.read("doc")).toEqual({ value: "B", fence: b.token });
  });

  it("lets the same holder write again with the same token", () => {
    const store = new FencedStore<string>();
    expect(store.write("doc", 34, "first")).toBe("applied");
    expect(store.write("doc", 34, "second")).toBe("applied");
    expect(store.write("doc", 33, "old")).toBe("stale");
    expect(store.read("doc")?.value).toBe("second");
  });
});
