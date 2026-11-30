import { describe, expect, it } from "vitest";

import { findRun, STEP_COUNT, type RunKey } from "@/entities/pattern/catalog/write-skew/simulation";
import {
  activeHops,
  liveOutcome,
  storeAt,
  waitSpans,
} from "@/entities/pattern/catalog/write-skew/stage";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";

const run = (key: Partial<RunKey>) =>
  findRun(VERIFIED, {
    db: "postgresql",
    scenario: "doctors",
    isolation: "REPEATABLE READ",
    lockingRead: false,
    ...key,
  });

describe("write skew stage", () => {
  it("ends every run with the table in its recorded final state", () => {
    for (const recorded of VERIFIED.runs) {
      const store = storeAt(recorded, STEP_COUNT);
      const label = `${recorded.db} ${recorded.scenario} ${recorded.isolation} ${recorded.lockingRead}`;
      expect(store.count, label).toBe(recorded.final?.count);
      expect(store.violated, label).toBe(recorded.final?.invariant === "broken");
      expect(
        store.rows.some((row) => row.pending),
        label,
      ).toBe(false);
    }
  });

  it("shows uncommitted writes, then turns the rows red when the second commit breaks the rule", () => {
    const anomaly = run({});
    const before = storeAt(anomaly, 6);
    expect(before.rows.map((row) => [row.value, row.pending])).toEqual([
      ["false", "T1"],
      ["false", "T2"],
    ]);
    expect(before.violated).toBe(false);
    expect(storeAt(anomaly, 7).count).toBe(1);
    const after = storeAt(anomaly, 8);
    expect(after.rows.map((row) => row.tone)).toEqual(["fail", "fail"]);
    expect(liveOutcome(anomaly, 8)).toEqual({ kind: "broken" });
  });

  it("PostgreSQL SERIALIZABLE rolls T2 back at COMMIT with 40001 (SSI)", () => {
    const ssi = run({ isolation: "SERIALIZABLE" });
    expect(liveOutcome(ssi, 7)).toEqual({ kind: "running" });
    expect(liveOutcome(ssi, 8)).toEqual({
      kind: "serialization",
      session: "T2",
      code: "40001",
      afterWait: false,
    });
    expect(storeAt(ssi, 8).rows.map((row) => row.value)).toEqual(["false", "true"]);
  });

  it("InnoDB REPEATABLE READ with FOR UPDATE makes T2 wait on a gap lock in the booking case", () => {
    const gap = run({ db: "mysql", scenario: "booking", lockingRead: true });
    const waiting = storeAt(gap, 5);
    expect(waiting.locked).toBe(true);
    expect(waiting.rows.find((row) => row.gap)?.tone).toBe("block");
    expect(liveOutcome(gap, 5)).toEqual({ kind: "blocked", session: "T2", done: false });
    expect(waitSpans(gap, 5, 0.5)).toEqual([{ session: "T2", from: 4, to: 5.5, open: true }]);
    expect(activeHops(gap, 5).map((hop) => [hop.index, hop.waiting])).toEqual([
      [3, true],
      [4, false],
    ]);
    expect(waitSpans(gap, 8)).toEqual([{ session: "T2", from: 4, to: 7, open: false }]);
    expect(liveOutcome(gap, 8)).toEqual({ kind: "blocked", session: "T2", done: true });
    expect(storeAt(gap, 8).rows.some((row) => row.gap)).toBe(false);
  });

  it("names a MySQL SERIALIZABLE abort as a deadlock (1213)", () => {
    const deadlock = run({ db: "mysql", isolation: "SERIALIZABLE" });
    expect(liveOutcome(deadlock, 6)).toMatchObject({
      kind: "deadlock",
      session: "T2",
      code: "1213",
    });
  });
});
