import { describe, expect, it } from "vitest";

import { check, Cluster, type Mode, type Op } from "@/snippets/cap-theorem/capCounter";

/**
 * One increment before a partition that cuts replica 2 off, one increment on each side during
 * it, a read on each side, then heal. The same requests as cap_test.go.
 */
function run(mode: Mode) {
  const cluster = new Cluster(3, mode);
  const history: Op[] = [];
  let at = 0;
  const inc = (r: number) => {
    at += 1;
    history.push({ kind: "inc", replica: r, answered: cluster.increment(r, at) });
  };
  const get = (r: number) => {
    const value = cluster.read(r);
    history.push({ kind: "get", replica: r, answered: value !== undefined, value });
  };
  inc(0);
  cluster.partition([0, 1], [2]);
  inc(0);
  inc(2);
  get(1);
  get(2);
  cluster.heal();
  const final = cluster.read(0) ?? Number.NaN;
  return { history, final, report: check(history, final) };
}

describe("cap-theorem counter", () => {
  it("leaves the minority side unanswered with CP, and stays correct", () => {
    const { history, report } = run("cp");
    expect(report).toEqual({ requests: 5, answered: 3, acked: 2, staleReads: 0, lost: 0 });
    expect(history.filter((op) => op.replica === 2).map((op) => op.answered)).toEqual([
      false,
      false,
    ]);
  });

  it("answers on both sides with last writer wins, and loses an increment on heal", () => {
    const { final, report } = run("ap-lww");
    expect(report).toEqual({ requests: 5, answered: 5, acked: 3, staleReads: 2, lost: 1 });
    expect(final).toBe(2);
  });

  it("answers on both sides and keeps every increment when counts merge", () => {
    const { final, report } = run("ap-merge");
    expect(report).toEqual({ requests: 5, answered: 5, acked: 3, staleReads: 2, lost: 0 });
    expect(final).toBe(3);
  });

  it("has nothing to trade without a partition", () => {
    for (const mode of ["cp", "ap-lww", "ap-merge"] as const) {
      const cluster = new Cluster(3, mode);
      const history: Op[] = [];
      for (let i = 0; i < 6; i += 1) {
        history.push({ kind: "inc", replica: i % 3, answered: cluster.increment(i % 3, i + 1) });
        const value = cluster.read((i + 1) % 3);
        history.push({ kind: "get", replica: (i + 1) % 3, answered: value !== undefined, value });
      }
      const report = check(history, cluster.read(0) ?? Number.NaN);
      expect(report, mode).toMatchObject({ answered: 12, staleReads: 0, lost: 0 });
    }
  });

  it("needs more than half for a majority", () => {
    const cluster = new Cluster(4, "cp");
    cluster.partition([0, 1], [2, 3]);
    expect([cluster.hasMajority(0), cluster.hasMajority(2)]).toEqual([false, false]);
  });
});
