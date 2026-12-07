import { describe, expect, it } from "vitest";

import {
  AffinityBalancer,
  ipHashKey,
  rendezvous,
  Sessions,
} from "@/snippets/sticky-session/affinity";

describe("session affinity", () => {
  it("sends requests in turn without affinity", () => {
    const lb = new AffinityBalancer("none", ["a", "b", "c"]);
    const picks = Array.from({ length: 4 }, () => lb.pick({ clientIp: "10.0.0.1" }).backend);
    expect(picks).toEqual(["a", "b", "c", "a"]);
  });

  it("binds with a cookie and keeps the binding", () => {
    const lb = new AffinityBalancer("cookie", ["a", "b", "c"]);
    lb.pick({ clientIp: "10.0.0.1" });
    const first = lb.pick({ clientIp: "10.0.0.2" });
    expect(first).toEqual({ backend: "b", setCookie: "b" });
    for (let i = 0; i < 5; i++)
      expect(lb.pick({ clientIp: "10.0.0.2", cookie: "b" })).toEqual({ backend: "b" });
  });

  it("picks again when the cookie names a backend that is gone", () => {
    const lb = new AffinityBalancer("cookie", ["a", "b", "c"]);
    lb.setBackends(["a", "b"]);
    const again = lb.pick({ clientIp: "10.0.0.3", cookie: "c" });
    expect(["a", "b"]).toContain(again.backend);
    expect(again.setCookie).toBe(again.backend);
  });

  it("keeps every client behind one NAT address on one backend with client-ip", () => {
    expect(ipHashKey("203.0.113.10")).toBe("203.0.113");
    const lb = new AffinityBalancer("client-ip", ["a", "b", "c"]);
    const office = new Set(
      Array.from({ length: 20 }, () => lb.pick({ clientIp: "203.0.113.10" }).backend),
    );
    expect(office.size).toBe(1);
    // Addresses in the same /24 share a backend too.
    expect(lb.pick({ clientIp: "198.51.100.1" }).backend).toBe(
      lb.pick({ clientIp: "198.51.100.200" }).backend,
    );
  });

  it("moves only the keys the new backend wins with rendezvous hashing", () => {
    const keys = Array.from({ length: 2000 }, (_, i) => `k${i}`);
    const before = keys.map((key) => rendezvous(key, ["a", "b", "c"]));
    const after = keys.map((key) => rendezvous(key, ["a", "b", "c", "d"]));
    const moved = keys.flatMap((_, i) => (before[i] === after[i] ? [] : [after[i]]));
    expect(new Set(moved)).toEqual(new Set(["d"]));
    expect(moved.length / keys.length).toBeGreaterThan(0.2);
    expect(moved.length / keys.length).toBeLessThan(0.3);
  });

  it("finds a memory session only on its own backend, a stored one anywhere", () => {
    const memory = new Sessions("memory");
    memory.create("a", "s1");
    expect(memory.has("a", "s1")).toBe(true);
    expect(memory.has("b", "s1")).toBe(false);
    memory.drop("a");
    expect(memory.has("a", "s1")).toBe(false);
    const store = new Sessions("store");
    store.create("a", "s1");
    expect(store.has("b", "s1")).toBe(true);
    store.drop("a");
    expect(store.has("c", "s1")).toBe(true);
  });
});
