import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  findRun,
  firstError,
  frameAt,
  outcomeOf,
  sessionState,
  stepView,
  type Database,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  ANOMALIES,
  DATABASES,
  DEFAULT_LEVEL,
  ISOLATION_LEVELS,
  matrix,
  runFor,
  simulate,
  THUMBNAIL,
  thumbnailAt,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/isolation-levels/verifiedRuns";
import {
  findRun as findWriteSkewRun,
  outcomeOf as writeSkewOutcome,
} from "@/entities/pattern/catalog/write-skew/simulation";
import { VERIFIED as WRITE_SKEW } from "@/entities/pattern/catalog/write-skew/verifiedRuns";

// Vitest runs from site/; the recorded runs live in the project's research folder.
const RESULTS = resolve(process.cwd(), "../research/verify/isolation-levels/results.tsv");

/** results.tsv read on its own, without the generator, so the two can't share a parsing bug. */
function readResults() {
  const [header = [], ...lines] = readFileSync(RESULTS, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("isolation levels model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per database, anomaly and level", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(
      DATABASES.length * ANOMALIES.length * ISOLATION_LEVELS.length,
    );
    expect(VERIFIED.versions.postgresql?.image).toBe("postgres:17.12");
    expect(VERIFIED.versions.mysql?.image).toBe("mysql:8.4.13");
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const run = findRun(VERIFIED, {
        db: row.db as Database,
        scenario: row.scenario ?? "",
        isolation: row.isolation ?? "",
      });
      if (row.step === "final") {
        expect(run.final, row.run_id).toEqual({
          anomaly: row.result === "anomaly",
          state: row.value,
          detail: row.message,
        });
        continue;
      }
      expect(run.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        value: row.value,
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: row.finished_at_step === "" ? null : Number(row.finished_at_step),
      });
    }
  });

  it("started every transaction with the TypeScript example's statements", () => {
    const begins = new Set(
      VERIFIED.runs.flatMap((run) =>
        run.steps
          .filter((step) => step.action === "begin")
          .map((step) => `${run.db}|${step.statement}`),
      ),
    );
    expect(begins).toContain("postgresql|BEGIN ISOLATION LEVEL REPEATABLE READ");
    expect(begins).toContain(
      "mysql|SET TRANSACTION ISOLATION LEVEL SERIALIZABLE; START TRANSACTION",
    );
  });
});

describe("the level x anomaly table (pinned from the recorded runs)", () => {
  it("PostgreSQL: three distinct levels, RU acts as RC, RR is a snapshot, SERIALIZABLE adds SSI", () => {
    const pg = matrix("postgresql");
    expect(pg["READ UNCOMMITTED"]).toEqual(pg["READ COMMITTED"]);
    expect(pg["READ COMMITTED"]).toEqual({
      "dirty-write": "waited",
      "dirty-read": "hidden",
      "non-repeatable-read": "anomaly",
      phantom: "anomaly",
      "phantom-locking-read": "anomaly",
      "read-skew": "anomaly",
      "lost-update": "anomaly",
      "write-skew": "anomaly",
    });
    expect(pg["REPEATABLE READ"]).toEqual({
      "dirty-write": "waited-aborted",
      "dirty-read": "hidden",
      "non-repeatable-read": "hidden",
      phantom: "hidden",
      "phantom-locking-read": "hidden",
      "read-skew": "hidden",
      "lost-update": "waited-aborted",
      "write-skew": "anomaly",
    });
    expect(pg.SERIALIZABLE).toEqual({ ...pg["REPEATABLE READ"], "write-skew": "aborted" });
  });

  it("MySQL InnoDB: RR hides changes from plain SELECT only; SERIALIZABLE waits or deadlocks", () => {
    const my = matrix("mysql");
    expect(my["READ UNCOMMITTED"]["dirty-read"]).toBe("anomaly");
    expect(my["READ COMMITTED"]).toEqual({ ...my["READ UNCOMMITTED"], "dirty-read": "hidden" });
    expect(my["REPEATABLE READ"]).toEqual({
      "dirty-write": "waited",
      "dirty-read": "hidden",
      "non-repeatable-read": "hidden",
      phantom: "hidden",
      "phantom-locking-read": "anomaly",
      "read-skew": "hidden",
      "lost-update": "anomaly",
      "write-skew": "anomaly",
    });
    expect(my.SERIALIZABLE).toEqual({
      "dirty-write": "waited",
      "dirty-read": "waited",
      "non-repeatable-read": "waited",
      phantom: "waited",
      "phantom-locking-read": "waited",
      "read-skew": "waited",
      "lost-update": "aborted",
      "write-skew": "aborted",
    });
  });

  it("no level lets a second writer overwrite an uncommitted write (P0)", () => {
    for (const db of DATABASES)
      for (const level of ISOLATION_LEVELS) {
        const run = runFor({ db, transactionIsolation: level, anomaly: "dirty-write" });
        expect(run.steps[3]?.finishedAtStep, `${db} ${level}`).toBe(5);
      }
  });

  it("errors are the documented ones", () => {
    const pgRr = runFor({
      db: "postgresql",
      transactionIsolation: "REPEATABLE READ",
      anomaly: "lost-update",
    });
    expect(firstError(pgRr)).toMatchObject({
      step: 6,
      session: "T2",
      sqlstate: "40001",
      message: "could not serialize access due to concurrent update",
      finishedAtStep: 7,
    });
    const myRr = runFor({
      db: "mysql",
      transactionIsolation: "REPEATABLE READ",
      anomaly: "lost-update",
    });
    expect(firstError(myRr)).toBeNull();
    expect(myRr.final.state).toBe("x=11");
    const mySer = runFor({
      db: "mysql",
      transactionIsolation: "SERIALIZABLE",
      anomaly: "lost-update",
    });
    expect(firstError(mySer)).toMatchObject({ step: 6, errorCode: "1213", sqlstate: "40001" });
  });

  it("InnoDB SERIALIZABLE locks plain SELECT inside START TRANSACTION even with autocommit on", () => {
    // The harness never turns autocommit off; T2's plain SELECT still waits for T1's row lock.
    const run = runFor({
      db: "mysql",
      transactionIsolation: "SERIALIZABLE",
      anomaly: "dirty-read",
    });
    expect(run.steps[3]).toMatchObject({
      action: "read",
      result: "ok-after-wait",
      value: "10",
      finishedAtStep: 5,
    });
  });

  it("agrees with the write-skew entry's own recorded runs", () => {
    for (const db of DATABASES)
      for (const isolation of ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"] as const) {
        const ours = outcomeOf(
          runFor({ db, transactionIsolation: isolation, anomaly: "write-skew" }),
        );
        const theirs = writeSkewOutcome(
          findWriteSkewRun(WRITE_SKEW, { db, scenario: "doctors", isolation, lockingRead: false }),
        );
        expect(ours, `${db} ${isolation}`).toBe(theirs);
      }
  });

  it("knows each product's default level", () => {
    expect(DEFAULT_LEVEL).toEqual({ postgresql: "READ COMMITTED", mysql: "REPEATABLE READ" });
  });
});

describe("isolation levels replay", () => {
  it("shows a waiting write until the commit that releases it", () => {
    const run = runFor({
      db: "mysql",
      transactionIsolation: "REPEATABLE READ",
      anomaly: "lost-update",
    });
    const write = run.steps[5];
    if (!write) throw new Error("missing step 6");
    expect(stepView(write, 5, 6)).toEqual({ kind: "waiting" });
    expect(stepView(write, 5, 7)).toEqual({ kind: "done", waited: true, finishedAtStep: 7 });
    expect(sessionState(run, "T2", 6)).toBe("waiting");
    expect(sessionState(run, "T2", 8)).toBe("committed");
  });

  it("exposes sessions, last reads and the outcome per tick", () => {
    const start = simulate(
      { db: "postgresql", transactionIsolation: "REPEATABLE READ", anomaly: "lost-update" },
      0,
    );
    expect(start.sessions.map((session) => session.state)).toEqual(["idle", "idle"]);
    expect(start.outcome).toBeNull();
    const end = simulate(
      { db: "postgresql", transactionIsolation: "REPEATABLE READ", anomaly: "lost-update" },
      99,
    );
    expect(end.cursor).toBe(8);
    expect(end.sessions).toEqual([
      { name: "T1", state: "committed", lastRead: "10" },
      { name: "T2", state: "aborted", lastRead: "10" },
    ]);
    expect(end.outcome).toBe("waited-aborted");
    const rolledBack = frameAt(
      runFor({ db: "mysql", transactionIsolation: "READ UNCOMMITTED", anomaly: "dirty-read" }),
      6,
    );
    expect(rolledBack.sessions).toEqual([
      { name: "T1", state: "rolled-back", lastRead: null },
      { name: "T2", state: "committed", lastRead: "11" },
    ]);
  });

  it("loops lost update at REPEATABLE READ: PostgreSQL rejects T2, MySQL loses an increment", () => {
    expect(thumbnailAt(0)).toEqual({ db: "postgresql", cursor: 0 });
    expect(thumbnailAt(THUMBNAIL.stepMs * 3)).toEqual({ db: "postgresql", cursor: 3 });
    expect(thumbnailAt(THUMBNAIL.passMs - 1)).toEqual({ db: "postgresql", cursor: 8 });
    expect(thumbnailAt(THUMBNAIL.passMs)).toEqual({ db: "mysql", cursor: 0 });
    expect(thumbnailAt(THUMBNAIL.stillAtMs)).toEqual({ db: "mysql", cursor: 8 });
    expect(thumbnailAt(THUMBNAIL.periodMs)).toEqual({ db: "postgresql", cursor: 0 });
    const outcomes = THUMBNAIL.dbs.map((db) =>
      outcomeOf(
        runFor({
          db,
          transactionIsolation: THUMBNAIL.transactionIsolation,
          anomaly: THUMBNAIL.anomaly,
        }),
      ),
    );
    expect(outcomes).toEqual(["waited-aborted", "anomaly"]);
    expect(
      runFor({ db: "postgresql", transactionIsolation: "REPEATABLE READ", anomaly: "lost-update" })
        .steps,
    ).toHaveLength(THUMBNAIL.stepCount);
  });
});
