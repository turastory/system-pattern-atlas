import { describe, expect, it } from "vitest";

import {
  findRun,
  outcomeOf,
  STEP_COUNT,
  type RunKey,
} from "@/entities/pattern/catalog/phantom-read/simulation";
import {
  liveOutcome,
  rangeLocked,
  storeAt,
  waitSpans,
} from "@/entities/pattern/catalog/phantom-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/phantom-read/verifiedRuns";

const run = (key: Partial<RunKey>) =>
  findRun(VERIFIED, { db: "mysql", isolation: "REPEATABLE READ", mode: "update", ...key });

const row = (key: Partial<RunKey>, cursor: number, id: number) =>
  storeAt(run(key), cursor).rows.find((item) => item.id === id);

describe("phantom read stage", () => {
  it("ends every run with the table and the outcome as recorded", () => {
    for (const recorded of VERIFIED.runs) {
      const label = `${recorded.db} ${recorded.isolation} ${recorded.mode}`;
      const store = storeAt(recorded, STEP_COUNT);
      expect(store.committed, label).toEqual(recorded.final?.ids);
      expect(
        store.rows.some((item) => item.pending || item.waiting || item.gapLock),
        label,
      ).toBe(false);
      if (recorded.mode === "update") {
        const settled = store.rows.filter((item) => item.settled).map((item) => item.id);
        expect([...settled].sort(), label).toEqual([...(recorded.final?.settled ?? [])].sort());
      }
      const expected = outcomeOf(recorded);
      expect(liveOutcome(recorded, STEP_COUNT).kind, label).toBe(expected);
    }
  });

  it("InnoDB REPEATABLE READ UPDATE: 3 rows changed after a 2-row SELECT, then order 4 shows up", () => {
    expect(liveOutcome(run({}), 5)).toEqual({ kind: "running" });
    const outcome = liveOutcome(run({}), 6);
    expect(outcome.kind).toBe("phantom");
    if (outcome.kind === "phantom") {
      expect(outcome.result.action).toBe("update");
      expect(outcome.result.affected).toBe(3);
    }
    expect(row({}, 6, 4)).toMatchObject({ pending: "T1", settled: true, phantom: true });
    expect(row({}, 7, 4)).toMatchObject({ seen: true, phantom: true, tone: "fail" });
    expect(row({}, 8, 4)).toMatchObject({ pending: null, settled: true });
  });

  it("PostgreSQL REPEATABLE READ keeps order 4 out of T1's results once it is committed", () => {
    const pg = { db: "postgresql", mode: "plain" } as const;
    expect(row(pg, 4, 4)).toMatchObject({ pending: "T2", seen: false });
    expect(row(pg, 6, 4)).toMatchObject({ pending: null, seen: false, tone: "on" });
    expect(liveOutcome(run(pg), 6)).toEqual({ kind: "hidden", seen: [1, 2] });
    expect(row({ db: "postgresql" }, 6, 4)).toMatchObject({ settled: false, seen: false });
  });

  it("InnoDB FOR UPDATE at REPEATABLE READ holds the gap from step 3 and makes the INSERT wait", () => {
    const locking = run({ mode: "for-update" });
    expect(rangeLocked(locking, 2)).toBe(false);
    expect(row({ mode: "for-update" }, 3, 4)).toMatchObject({ absent: true, gapLock: true });
    expect(row({ mode: "for-update" }, 4, 4)).toMatchObject({ waiting: true, tone: "block" });
    expect(liveOutcome(locking, 4)).toEqual({ kind: "blocked", done: false });
    expect(waitSpans(locking, 5, 0.5)).toEqual([{ session: "T2", from: 4, to: 5.5, open: true }]);
    expect(waitSpans(locking, 8)).toEqual([{ session: "T2", from: 4, to: 8, open: false }]);
    expect(liveOutcome(locking, 8)).toEqual({ kind: "blocked", done: true });
  });

  it("InnoDB plain SELECT then FOR UPDATE: the locking read returns order 4, the next plain read doesn't", () => {
    const key = { mode: "plain-then-for-update" } as const;
    expect(row(key, 6, 4)).toMatchObject({ seen: true, phantom: true });
    expect(row(key, 7, 4)).toMatchObject({ seen: false, phantom: false });
    expect(liveOutcome(run(key), 8).kind).toBe("phantom");
  });

  it("PostgreSQL FOR UPDATE never locks the range", () => {
    for (const isolation of ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"] as const) {
      const locking = run({ db: "postgresql", isolation, mode: "for-update" });
      for (let cursor = 0; cursor <= STEP_COUNT; cursor += 1)
        expect(rangeLocked(locking, cursor)).toBe(false);
    }
  });
});
