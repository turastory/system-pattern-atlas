import { describe, expect, it } from "vitest";

import {
  CachingReports,
  ForbiddenError,
  GuardedReports,
  LazyReports,
  withCallLog,
  type Reports,
  type User,
} from "@/snippets/proxy/reportsProxy";

const bob: User = { name: "bob", role: "viewer" };
const carol: User = { name: "carol", role: "ops" };
const alice: User = { name: "alice", role: "admin" };

/** The real store: report i is from day i % 365; purge deletes through its own delete. */
class Store implements Reports {
  static built = 0;
  readonly days = new Map<number, number>();
  gets = 0;
  deletes = 0;

  constructor(size: number) {
    Store.built += 1;
    for (let id = 0; id < size; id++) this.days.set(id, id % 365);
  }

  async get(_user: User, id: number) {
    this.gets += 1;
    return `report ${id}`;
  }

  async delete(_user: User, id: number) {
    if (!this.days.delete(id)) throw new Error(`report ${id}: not found`);
    this.deletes += 1;
  }

  async purge(user: User, beforeDay: number) {
    const old = [...this.days].filter(([, day]) => day < beforeDay).map(([id]) => id);
    for (const id of old) await this.delete(user, id);
    return old.length;
  }
}

describe("virtual proxy", () => {
  it("builds the real store on the first call, once", async () => {
    Store.built = 0;
    const reports = new LazyReports(() => new Store(2000));
    expect(Store.built).toBe(0);
    await Promise.all([reports.get(bob, 1), reports.get(bob, 2), reports.get(bob, 3)]);
    expect(Store.built).toBe(1);
  });
});

describe("caching proxy", () => {
  it("answers repeats from memory and evicts the least recently used", async () => {
    const store = new Store(10);
    const cache = new CachingReports(store, 2);
    for (const id of [1, 2, 1, 3, 2, 1]) await cache.get(bob, id);
    // 1 miss, 2 miss, 1 hit, 3 miss (evicts 2), 2 miss (evicts 1), 1 miss
    expect([cache.hits, cache.misses, store.gets]).toEqual([1, 5, 5]);
  });

  it("drops an entry when it is deleted", async () => {
    const store = new Store(10);
    const cache = new CachingReports(store, 4);
    await cache.get(alice, 1);
    await cache.delete(alice, 1);
    await expect(cache.get(alice, 1)).resolves.toBe("report 1");
    expect(store.gets).toBe(2);
  });
});

describe("protection proxy", () => {
  it("checks roles and audits what it lets through", async () => {
    const audit: string[] = [];
    const reports = new GuardedReports(new Store(2000), (line) => audit.push(line));
    await expect(reports.delete(bob, 5)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(reports.delete(carol, 6)).rejects.toBeInstanceOf(ForbiddenError);
    await reports.delete(alice, 10);
    expect(audit).toEqual(["delete id=10 by=alice"]);
  });

  it("never sees the deletes the store makes on itself", async () => {
    const audit: string[] = [];
    const store = new Store(2000);
    const reports = new GuardedReports(store, (line) => audit.push(line));
    expect(await reports.purge(carol, 30)).toBe(180);
    expect(store.deletes).toBe(180);
    expect(audit).toEqual(["purge before=30 by=carol"]);
  });
});

describe("JavaScript Proxy object", () => {
  it("reports calls made on the proxy, but not the target's calls on itself", async () => {
    const calls: string[] = [];
    const store = new Store(2000);
    const logged = withCallLog(store, (method) => calls.push(method));
    await logged.purge(alice, 30);
    expect(calls).toEqual(["purge"]);
    expect(store.deletes).toBe(180);
    expect(logged).not.toBe(store);
  });

  it("can't forward a Map with an empty handler", () => {
    const map = new Proxy(new Map([["a", 1]]), {});
    expect(() => map.size).toThrow(TypeError);
  });
});
