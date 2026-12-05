import { describe, expect, it } from "vitest";

import { MemoryTransport, Proposer, valueFor } from "@/snippets/paxos/paxos";

describe("paxos snippet", () => {
  it("chooses with one acceptor down but not with two", () => {
    const t = new MemoryTransport(3);
    const p = new Proposer(1, 3);
    t.down.add(2);
    expect(p.propose(t, 1, "A")).toBe("A");
    t.down.add(1);
    expect(p.propose(t, 2, "A")).toBeUndefined();
  });

  it("makes a later proposer repropose the accepted value", () => {
    const t = new MemoryTransport(3);
    const p1 = new Proposer(1, 3);
    const n1 = p1.nextBallot();
    expect(p1.prepare(t, n1, 1)).toHaveLength(3);
    // The accept request reaches acceptors 0 and 1 only: A is chosen.
    t.acceptors[0]!.accept(n1, 1, "A");
    t.acceptors[1]!.accept(n1, 1, "A");
    t.down.add(0);
    expect(new Proposer(2, 3).propose(t, 1, "B")).toBe("A");
  });

  it("picks the value of the highest-numbered proposal", () => {
    const promise = (round: number, proposer: number, value: string) => ({
      ok: true,
      promised: { round, proposer },
      accepted: new Map([[1, { ballot: { round, proposer }, value }]]),
    });
    expect(valueFor([promise(1, 1, "A"), promise(2, 2, "B")], 1, "C")).toEqual({
      value: "B",
      gaveUp: true,
    });
    expect(valueFor([], 1, "C")).toEqual({ value: "C", gaveUp: false });
  });

  it("lets duelling proposers keep each other from choosing", () => {
    const t = new MemoryTransport(3);
    const p1 = new Proposer(1, 3);
    const p2 = new Proposer(2, 3);
    let n1 = p1.nextBallot();
    p1.prepare(t, n1, 1);
    for (let round = 0; round < 4; round++) {
      const n2 = p2.nextBallot(n1);
      expect(p2.prepare(t, n2, 1)).toBeDefined();
      expect(p1.accept(t, n1, 1, "A")).toBe(false);
      n1 = p1.nextBallot(n2);
      expect(p1.prepare(t, n1, 1)).toBeDefined();
      expect(p2.accept(t, n2, 1, "B")).toBe(false);
    }
    expect(t.acceptors.every((a) => a.log.size === 0)).toBe(true);
    expect(p1.accept(t, n1, 1, "A")).toBe(true);
  });

  it("needs fewer requests when a stable leader runs phase 1 once", () => {
    const basic = new MemoryTransport(3);
    const p = new Proposer(1, 3);
    for (let instance = 1; instance <= 5; instance++) p.propose(basic, instance, "v");
    const multi = new MemoryTransport(3);
    const leader = new Proposer(1, 3);
    const n = leader.nextBallot();
    leader.prepare(multi, n, 1);
    for (let instance = 1; instance <= 5; instance++) leader.accept(multi, n, instance, "v");
    expect([basic.requests, multi.requests]).toEqual([30, 18]);
  });
});
