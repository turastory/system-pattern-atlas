import { describe, expect, it } from "vitest";

import {
  blockFor,
  overlaps,
  readInSession,
  readReplicas,
  reconcile,
  Replica,
  SessionGuard,
  type Cell,
  type ConsistencyLevel,
} from "@/snippets/eventual-consistency/eventualConsistency";

const v0: Cell = { value: "v0", timestamp: 0 };
const v1: Cell = { value: "v1", timestamp: 1 };
const v2: Cell = { value: "v2", timestamp: 2 };

describe("tunable consistency", () => {
  it("counts a quorum as a majority", () => {
    expect([1, 2, 3, 4, 5].map((n) => blockFor("QUORUM", n))).toEqual([1, 2, 2, 3, 3]);
    expect(blockFor("ONE", 3)).toBe(1);
    expect(blockFor("ALL", 3)).toBe(3);
  });

  it("overlaps only when R + W > N", () => {
    expect(overlaps("QUORUM", "QUORUM", 3)).toBe(true);
    expect(overlaps("ONE", "ALL", 3)).toBe(true);
    expect(overlaps("ONE", "QUORUM", 3)).toBe(false);
    expect(overlaps("ONE", "ONE", 3)).toBe(false);
  });

  it("keeps the newest timestamp on every replica (last write wins)", () => {
    const replica = new Replica("r1", v0);
    expect(replica.apply(v2)).toBe(true);
    expect(replica.apply(v1)).toBe(false);
    expect(replica.cell).toEqual(v2);
    expect(reconcile([v1, v2, v0])).toEqual(v2);
  });

  it("repairs the stale replicas it read when read repair blocks", () => {
    const fresh = new Replica("r1", v1);
    const stale = new Replica("r2", v0);
    expect(readReplicas([fresh, stale], "BLOCKING")).toEqual({ cell: v1, repaired: ["r2"] });
    expect(stale.cell).toEqual(v1);
  });

  it("answers with the newest cell but leaves replicas alone without read repair", () => {
    const stale = new Replica("r2", v0);
    expect(readReplicas([new Replica("r1", v1), stale], "NONE")).toEqual({
      cell: v1,
      repaired: [],
    });
    expect(stale.cell).toEqual(v0);
  });

  it("never repairs a read at ONE", () => {
    expect(readReplicas([new Replica("r3", v0)], "BLOCKING")).toEqual({ cell: v0, repaired: [] });
  });
});

describe("session guard", () => {
  const replicaFor =
    (cells: Partial<Record<ConsistencyLevel, Cell>>, calls: ConsistencyLevel[]) =>
    (level: ConsistencyLevel) => {
      calls.push(level);
      return Promise.resolve(cells[level] ?? v0);
    };

  it("retries at QUORUM when ONE would hide the session's own write", async () => {
    const session = new SessionGuard();
    session.observe(v1); // the write was acknowledged
    const calls: ConsistencyLevel[] = [];
    const result = await readInSession(session, replicaFor({ ONE: v0, QUORUM: v1 }, calls));
    expect(result).toEqual({ cell: v1, level: "QUORUM" });
    expect(calls).toEqual(["ONE", "QUORUM"]);
  });

  it("keeps reads monotonic after the session saw a newer value", async () => {
    const session = new SessionGuard();
    await readInSession(session, replicaFor({ ONE: v2 }, []));
    expect(session.accepts(v1)).toBe(false);
    const calls: ConsistencyLevel[] = [];
    const result = await readInSession(session, replicaFor({ ONE: v1, QUORUM: v2 }, calls));
    expect(result.cell).toEqual(v2);
    expect(calls).toEqual(["ONE", "QUORUM"]);
  });

  it("stays on the fast path when the replica is current", async () => {
    const session = new SessionGuard();
    session.observe(v1);
    const calls: ConsistencyLevel[] = [];
    expect(await readInSession(session, replicaFor({ ONE: v1 }, calls))).toEqual({
      cell: v1,
      level: "ONE",
    });
    expect(calls).toEqual(["ONE"]);
  });
});
