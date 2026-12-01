import { describe, expect, it } from "vitest";

import {
  narrowLayout,
  wideLayout,
  wrapText,
} from "@/entities/pattern/catalog/isolation-levels/layout";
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
  ansiAllows,
  cellOf,
  evidenceOf,
  liveOutcome,
  shortStatement,
  shownView,
  waitSpans,
} from "@/entities/pattern/catalog/isolation-levels/stage";
import { VERIFIED } from "@/entities/pattern/catalog/isolation-levels/verifiedRuns";

const run = (db: Database, transactionIsolation: IsolationLevel, anomaly: Anomaly) =>
  runFor({ db, transactionIsolation, anomaly });

describe("isolation levels stage", () => {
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
    expect(ansiAllows("lost-update", "READ UNCOMMITTED")).toBeNull();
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
    expect(evidenceOf(mysql)).toEqual({ kind: "state", state: "x = 11", commits: 2 });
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

  it("reads the evidence of a read anomaly from the recorded reads", () => {
    expect(evidenceOf(run("postgresql", "READ COMMITTED", "non-repeatable-read"))).toMatchObject({
      session: "T1",
      reads: [
        { key: null, value: "10" },
        { key: null, value: "11" },
      ],
    });
    expect(evidenceOf(run("mysql", "REPEATABLE READ", "phantom-locking-read"))).toMatchObject({
      rows: true,
      reads: [{ value: "2" }, { value: "3" }],
    });
    expect(evidenceOf(run("mysql", "READ COMMITTED", "read-skew"))).toMatchObject({
      reads: [
        { key: "x", value: "50" },
        { key: "y", value: "60" },
      ],
    });
  });
});

describe("isolation levels stage layout", () => {
  it.each([
    ["wide", wideLayout()],
    ["narrow", narrowLayout()],
  ] as const)("keeps badges in reading order and statements in width (%s)", (_, layout) => {
    const longest = Math.max(...VERIFIED.runs.map((recorded) => recorded.steps.length));
    for (let n = 2; n <= longest; n += 1)
      expect(layout.stepX(n)).toBeGreaterThan(layout.stepX(n - 1));
    expect(layout.stepX(longest) + layout.badgeR + 4).toBeLessThanOrEqual(
      layout.lane.x + layout.lane.w,
    );
    const { chars } = layout.statement;
    for (const recorded of VERIFIED.runs) {
      recorded.steps.forEach((step, index) => {
        const prefix = `${index + 1}  ${step.session}  `;
        const lines = wrapText(shortStatement(step), chars - prefix.length);
        for (const line of lines) expect(line.length).toBeLessThanOrEqual(chars - prefix.length);
        // The statement and the error each get two lines at most.
        expect(lines.length).toBeLessThanOrEqual(2);
        if (!step.result.startsWith("error")) return;
        const code = step.errorCode ? `${step.errorCode} (${step.sqlstate})` : step.sqlstate;
        const error = `ERROR ${code}: ${step.message.split(";")[0] ?? ""}`;
        expect(wrapText(error, chars).length).toBeLessThanOrEqual(2);
      });
    }
  });
});
