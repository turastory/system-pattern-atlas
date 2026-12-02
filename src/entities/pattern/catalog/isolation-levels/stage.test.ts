import { describe, expect, it } from "vitest";
import { firstError, outcomeOf } from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  ANOMALIES,
  ISOLATION_LEVELS,
  runFor,
  type Anomaly,
  type Database,
  type IsolationLevel,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import {
  cellOf,
  liveOutcome,
  shownView,
  waitSpans,
} from "@/entities/pattern/catalog/isolation-levels/stage";
import { VERIFIED } from "@/entities/pattern/catalog/isolation-levels/verifiedRuns";

const run = (db: Database, transactionIsolation: IsolationLevel, anomaly: Anomaly) =>
  runFor({ db, transactionIsolation, anomaly });

/** ANSI SQL-92: P1 is allowed only at READ UNCOMMITTED, P2 up to READ COMMITTED, P3 up to REPEATABLE READ. */
const ANSI_P: Partial<Record<Anomaly, number>> = {
  "dirty-read": 1,
  "non-repeatable-read": 2,
  phantom: 3,
  "phantom-locking-read": 3,
};
const LEVEL_RANK: Record<IsolationLevel, number> = {
  "READ UNCOMMITTED": 1,
  "READ COMMITTED": 2,
  "REPEATABLE READ": 3,
  SERIALIZABLE: 4,
};
const ansiAllows = (anomaly: Anomaly, level: IsolationLevel) => {
  const p = ANSI_P[anomaly];
  return p === undefined ? null : LEVEL_RANK[level] <= p;
};

describe("isolation levels stage", () => {
  it("never shows an anomaly the ANSI table forbids, and shows engines preventing more", () => {
    const exceeds: string[] = [];
    for (const db of ["postgresql", "mysql"] as const) {
      for (const level of ISOLATION_LEVELS) {
        for (const { id } of ANOMALIES) {
          const allowed = ansiAllows(id, level);
          const outcome = outcomeOf(run(db, level, id));
          if (allowed === false) expect(outcome, `${db} ${level} ${id}`).not.toBe("anomaly");
          if (allowed === true && outcome !== "anomaly") exceeds.push(`${db} ${level} ${id}`);
        }
      }
    }
    expect(exceeds).toContain("postgresql READ UNCOMMITTED dirty-read");
    expect(exceeds).toContain("postgresql REPEATABLE READ phantom");
    expect(exceeds).toContain("mysql REPEATABLE READ phantom");
    expect(exceeds).not.toContain("mysql REPEATABLE READ phantom-locking-read");
  });

  it("ends every recorded run with its recorded outcome and error code", () => {
    for (const recorded of VERIFIED.runs) {
      const label = `${recorded.db} ${recorded.isolation} ${recorded.scenario}`;
      const end = liveOutcome(recorded, recorded.steps.length);
      const outcome = outcomeOf(recorded);
      const error = firstError(recorded);
      if (error) {
        expect(end, label).toMatchObject({
          kind: "error",
          session: error.session,
          code: error.errorCode || error.sqlstate,
          deadlock: error.errorCode === "1213",
          afterWait: outcome === "waited-aborted",
        });
      } else {
        expect(end.kind, label).toBe(outcome);
      }
      expect(cellOf(recorded), label).toEqual({
        outcome,
        code: error ? error.errorCode || error.sqlstate : null,
      });
      expect(outcome === "anomaly", label).toBe(recorded.final.anomaly);
    }
  });

  it("splits REPEATABLE READ lost update: PostgreSQL waits, then 40001; InnoDB loses one", () => {
    const pg = run("postgresql", "REPEATABLE READ", "lost-update");
    expect(liveOutcome(pg, 6)).toEqual({ kind: "waiting", session: "T2" });
    expect(liveOutcome(pg, 7)).toEqual({
      kind: "error",
      session: "T2",
      code: "40001",
      deadlock: false,
      afterWait: true,
    });
    const mysql = run("mysql", "REPEATABLE READ", "lost-update");
    expect(liveOutcome(mysql, 8)).toEqual({ kind: "anomaly" });
  });

  it("names SERIALIZABLE write skew's 40001 at COMMIT and InnoDB's deadlock 1213", () => {
    expect(liveOutcome(run("postgresql", "SERIALIZABLE", "write-skew"), 8)).toMatchObject({
      kind: "error",
      code: "40001",
      afterWait: false,
    });
    expect(liveOutcome(run("mysql", "SERIALIZABLE", "write-skew"), 6)).toMatchObject({
      kind: "error",
      code: "1213",
      deadlock: true,
    });
  });

  it("keeps a blocked session's COMMIT unsent and draws one wait", () => {
    const blocked = run("mysql", "SERIALIZABLE", "non-repeatable-read");
    expect(shownView(blocked, 4, 5)).toEqual({ kind: "pending" });
    expect(waitSpans(blocked, 6, 0.5)).toEqual([{ session: "T2", from: 4, to: 6.5, open: true }]);
    expect(waitSpans(blocked, 7)).toEqual([{ session: "T2", from: 4, to: 7, open: false }]);
    expect(liveOutcome(blocked, 7)).toEqual({ kind: "waited" });
  });
});
