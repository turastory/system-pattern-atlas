import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  findRun,
  firstError,
  outcomeOf,
  sessionState,
  STEP_COUNT,
  stepView,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  type Database,
  type Isolation,
  type Scenario,
} from "@/entities/pattern/catalog/write-skew/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";

// Vitest runs from site/; the recorded runs live in the project's research folder.
const RESULTS = resolve(process.cwd(), "../research/verify/write-skew/results.tsv");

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

describe("write skew model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per database, example, isolation level and read mode", () => {
    const runIds = new Set(rows.map((row) => row.run_id));
    expect(VERIFIED.runs).toHaveLength(runIds.size);
    expect(VERIFIED.runs).toHaveLength(2 * 3 * 3 * 2);
    expect(VERIFIED.date).toBe(rows[0]?.date);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const run = findRun(VERIFIED, {
        db: row.db as Database,
        scenario: row.scenario as Scenario,
        isolation: row.isolation as Isolation,
        lockingRead: row.locking_read === "for-update",
      });
      expect(run.image, row.run_id).toBe(row.image);
      if (row.step === "final") {
        expect(run.final, row.run_id).toEqual({
          invariant: row.result,
          count: Number(row.rows),
          state: row.message,
        });
        continue;
      }
      const step = run.steps[Number(row.step) - 1];
      expect(step, `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        rows: row.rows === "" ? null : Number(row.rows),
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: row.finished_at_step === "" ? null : Number(row.finished_at_step),
      });
    }
  });
});

describe("write skew outcomes (pinned from the recorded runs)", () => {
  const outcome = (db: Database, scenario: Scenario, isolation: Isolation, lockingRead: boolean) =>
    outcomeOf(findRun(VERIFIED, { db, scenario, isolation, lockingRead }));

  it("PostgreSQL READ COMMITTED and REPEATABLE READ let both commit with a plain SELECT", () => {
    for (const isolation of ["READ COMMITTED", "REPEATABLE READ"] as const) {
      expect(outcome("postgresql", "doctors", isolation, false)).toBe("anomaly");
      expect(
        findRun(VERIFIED, { db: "postgresql", scenario: "doctors", isolation, lockingRead: false })
          .final,
      ).toMatchObject({ count: 0, state: "Alice=off,Bob=off" });
    }
  });

  it("PostgreSQL SERIALIZABLE fails T2's COMMIT with 40001", () => {
    const run = findRun(VERIFIED, {
      db: "postgresql",
      scenario: "doctors",
      isolation: "SERIALIZABLE",
      lockingRead: false,
    });
    expect(outcomeOf(run)).toBe("aborted");
    expect(firstError(run)).toMatchObject({
      step: 8,
      session: "T2",
      action: "commit",
      sqlstate: "40001",
      message: "could not serialize access due to read/write dependencies among transactions",
    });
    expect(run.final).toMatchObject({ invariant: "held", count: 1 });
  });

  it("MySQL InnoDB READ COMMITTED and REPEATABLE READ let both commit with a plain SELECT", () => {
    for (const isolation of ["READ COMMITTED", "REPEATABLE READ"] as const) {
      expect(outcome("mysql", "doctors", isolation, false)).toBe("anomaly");
    }
  });

  it("MySQL InnoDB SERIALIZABLE: T1's UPDATE waits on T2's shared lock, T2's UPDATE deadlocks", () => {
    const run = findRun(VERIFIED, {
      db: "mysql",
      scenario: "doctors",
      isolation: "SERIALIZABLE",
      lockingRead: false,
    });
    expect(outcomeOf(run)).toBe("aborted");
    expect(run.steps[4]).toMatchObject({
      session: "T1",
      action: "write",
      result: "ok-after-wait",
      finishedAtStep: 6,
    });
    expect(firstError(run)).toMatchObject({
      step: 6,
      session: "T2",
      sqlstate: "40001",
      errorCode: "1213",
      message: "Deadlock found when trying to get lock; try restarting transaction",
    });
  });

  it("FOR UPDATE on existing rows makes T2 wait for T1's commit", () => {
    expect(outcome("postgresql", "doctors", "READ COMMITTED", true)).toBe("waited");
    for (const isolation of ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"] as const) {
      expect(outcome("mysql", "doctors", isolation, true)).toBe("waited");
    }
    // PostgreSQL REPEATABLE READ and SERIALIZABLE: the wait ends in 40001 instead of a fresh read.
    for (const isolation of ["REPEATABLE READ", "SERIALIZABLE"] as const) {
      const run = findRun(VERIFIED, {
        db: "postgresql",
        scenario: "doctors",
        isolation,
        lockingRead: true,
      });
      expect(outcomeOf(run)).toBe("waited-aborted");
      expect(firstError(run)).toMatchObject({
        step: 4,
        sqlstate: "40001",
        message: "could not serialize access due to concurrent update",
        finishedAtStep: 7,
      });
    }
  });

  it("FOR UPDATE does not stop the phantom case in PostgreSQL or InnoDB READ COMMITTED", () => {
    for (const scenario of ["booking", "booking-empty"] as const) {
      for (const isolation of ["READ COMMITTED", "REPEATABLE READ"] as const) {
        expect(outcome("postgresql", scenario, isolation, true)).toBe("anomaly");
      }
      expect(outcome("mysql", scenario, "READ COMMITTED", true)).toBe("anomaly");
      expect(outcome("postgresql", scenario, "SERIALIZABLE", false)).toBe("aborted");
    }
  });

  it("InnoDB REPEATABLE READ FOR UPDATE locks the scanned range, so the booking case waits", () => {
    expect(outcome("mysql", "booking", "REPEATABLE READ", true)).toBe("waited");
    // Empty table: both get gap locks, then the two INSERTs deadlock.
    const empty = findRun(VERIFIED, {
      db: "mysql",
      scenario: "booking-empty",
      isolation: "REPEATABLE READ",
      lockingRead: true,
    });
    expect(outcomeOf(empty)).toBe("aborted");
    expect(firstError(empty)).toMatchObject({
      step: 6,
      action: "write",
      errorCode: "1213",
      sqlstate: "40001",
    });
  });
});

describe("write skew replay", () => {
  const run = findRun(VERIFIED, {
    db: "mysql",
    scenario: "doctors",
    isolation: "REPEATABLE READ",
    lockingRead: true,
  });

  it("shows a blocked read as waiting until the step that released it", () => {
    const read = run.steps[3];
    if (!read) throw new Error("missing step 4");
    expect(stepView(read, 3, 3)).toEqual({ kind: "pending" });
    expect(stepView(read, 3, 4)).toEqual({ kind: "waiting" });
    expect(stepView(read, 3, 6)).toEqual({ kind: "waiting" });
    expect(stepView(read, 3, 7)).toEqual({ kind: "done", waited: true, finishedAtStep: 7 });
    expect(sessionState(run, "T2", 5)).toBe("waiting");
    expect(sessionState(run, "T2", STEP_COUNT)).toBe("committed");
    expect(sessionState(run, "T1", 7)).toBe("committed");
  });

  it("loops the classic run on the card: both read 2, both update, both commit, 0 on call", () => {
    const thumb = findRun(VERIFIED, THUMBNAIL_KEY);
    expect(thumb.steps.filter((step) => step.action === "read").map((step) => step.rows)).toEqual([
      2, 2,
    ]);
    expect(thumb.steps.every((step) => step.result === "ok")).toBe(true);
    expect(thumb.final).toEqual({ invariant: "broken", count: 0, state: "Alice=off,Bob=off" });
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stepMs * 3)).toBe(3);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.periodMs - 1)).toBe(STEP_COUNT);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stillAtMs)).toBe(STEP_COUNT);
    expect(sessionState(thumb, "T1", STEP_COUNT)).toBe("committed");
    expect(sessionState(thumb, "T2", STEP_COUNT)).toBe("committed");
  });
});
