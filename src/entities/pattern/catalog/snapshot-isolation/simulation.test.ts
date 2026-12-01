import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  firstError,
  outcomeOf,
  sessionState,
  type Database,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  LEVELS,
  readViewOf,
  runFor,
  SCENARIOS,
  simulate,
  snapshotStep,
  THUMBNAIL,
  thumbnailCursor,
  versionsAt,
  type Level,
  type Scenario,
} from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/snapshot-isolation/verifiedRuns";

const RESULTS = resolve(process.cwd(), "../research/verify/snapshot-isolation/results.tsv");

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

const run = (db: Database, transactionIsolation: Level, scenario: Scenario) =>
  runFor({ db, transactionIsolation, scenario });

describe("snapshot isolation model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per database, level and scenario", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(2 * LEVELS.length * SCENARIOS.length);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = run(row.db as Database, row.isolation as Level, row.scenario as Scenario);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toEqual({
          anomaly: row.result === "anomaly",
          state: row.value,
          detail: row.message,
        });
        continue;
      }
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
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
});

describe("first-updater-wins (pinned from the recorded runs)", () => {
  it("PostgreSQL REPEATABLE READ: the second updater waits, then fails with 40001 when the first commits", () => {
    const recorded = run("postgresql", "REPEATABLE READ", "update-conflict-commit");
    expect(outcomeOf(recorded)).toBe("waited-aborted");
    expect(firstError(recorded)).toMatchObject({
      step: 6,
      session: "T2",
      sqlstate: "40001",
      message: "could not serialize access due to concurrent update",
      finishedAtStep: 7,
    });
    expect(recorded.final.state).toBe("x=11");
  });

  it("goes ahead when the first updater rolls back", () => {
    const recorded = run("postgresql", "REPEATABLE READ", "update-conflict-rollback");
    expect(recorded.steps[5]).toMatchObject({ result: "ok-after-wait", finishedAtStep: 7 });
    expect(sessionState(recorded, "T2", 8)).toBe("committed");
    expect(recorded.final.state).toBe("x=11");
  });

  it("fails at once, without waiting, when the first updater has already committed", () => {
    const recorded = run("postgresql", "REPEATABLE READ", "update-after-commit");
    expect(outcomeOf(recorded)).toBe("aborted");
    expect(firstError(recorded)).toMatchObject({
      step: 7,
      sqlstate: "40001",
      finishedAtStep: null,
    });
  });

  it("rejects even v = v + 1, which READ COMMITTED applies to the latest value", () => {
    expect(firstError(run("postgresql", "REPEATABLE READ", "increment-conflict"))).toMatchObject({
      step: 6,
      sqlstate: "40001",
    });
    for (const db of ["postgresql", "mysql"] as const)
      expect(run(db, "READ COMMITTED", "increment-conflict").final.state).toBe("x=12");
  });

  it("InnoDB REPEATABLE READ has no such check: lost update, and its UPDATE sees the latest row", () => {
    const lost = run("mysql", "REPEATABLE READ", "update-conflict-commit");
    expect(outcomeOf(lost)).toBe("anomaly");
    expect(lost.final.state).toBe("x=11");
    expect(outcomeOf(run("mysql", "REPEATABLE READ", "update-after-commit"))).toBe("anomaly");
    const increment = run("mysql", "REPEATABLE READ", "increment-conflict");
    expect(
      increment.steps
        .filter((step) => step.session === "T2" && step.action === "read")
        .map((step) => step.value),
    ).toEqual(["10", "12"]);
    expect(increment.final.state).toBe("x=12");
  });

  it("InnoDB SERIALIZABLE resolves the same history with a deadlock", () => {
    expect(firstError(run("mysql", "SERIALIZABLE", "update-conflict-commit"))).toMatchObject({
      step: 6,
      errorCode: "1213",
      sqlstate: "40001",
    });
  });
});

describe("when the snapshot is taken", () => {
  it("both take it at the first read, not at BEGIN, and keep it at REPEATABLE READ", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      const reads = (level: Level) =>
        run(db, level, "snapshot-start")
          .steps.filter((step) => step.session === "T1" && step.action === "read")
          .map((step) => step.value);
      expect(reads("REPEATABLE READ"), db).toEqual(["11", "11"]);
      expect(reads("READ COMMITTED"), db).toEqual(["11", "12"]);
    }
  });

  it("marks the step at which each snapshot was taken", () => {
    const recorded = run("postgresql", "REPEATABLE READ", "snapshot-start");
    expect(snapshotStep(recorded, "T1", 4)).toBeNull();
    expect(snapshotStep(recorded, "T1", 5)).toBe(5);
    expect(snapshotStep(recorded, "T2", 3)).toBe(3);
    expect(
      snapshotStep(run("postgresql", "READ COMMITTED", "snapshot-start"), "T1", 10),
    ).toBeNull();
    expect(readViewOf("mysql", "SERIALIZABLE")).toBe("locking");
    expect(readViewOf("postgresql", "SERIALIZABLE")).toBe("transaction");
  });
});

describe("read-only transaction anomaly (Fekete, O'Neil and O'Neil 2004)", () => {
  it("snapshot isolation lets T3 print x=0, y=20 while the withdrawal paid the penalty", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      const recorded = run(db, "REPEATABLE READ", "read-only-anomaly");
      expect(outcomeOf(recorded), db).toBe("anomaly");
      expect(recorded.steps[7]?.value).toBe("x=0,y=20");
      expect(recorded.final.state).toBe("x=-11,y=20");
    }
  });

  it("PostgreSQL SERIALIZABLE fails T2's write; InnoDB SERIALIZABLE deadlocks T3's read", () => {
    const pg = run("postgresql", "SERIALIZABLE", "read-only-anomaly");
    expect(firstError(pg)).toMatchObject({
      step: 10,
      session: "T2",
      sqlstate: "40001",
      message: "could not serialize access due to read/write dependencies among transactions",
    });
    expect(sessionState(pg, "T3", 11)).toBe("committed");
    const my = run("mysql", "SERIALIZABLE", "read-only-anomaly");
    expect(firstError(my)).toMatchObject({ step: 8, session: "T3", errorCode: "1213" });
  });
});

describe("snapshot isolation stage state", () => {
  it("tracks row versions and their status per tick", () => {
    const recorded = run("postgresql", "REPEATABLE READ", "update-conflict-commit");
    expect(versionsAt(recorded, 5)).toEqual([
      { step: 5, session: "T1", row: "x", value: 11, status: "uncommitted" },
    ]);
    expect(versionsAt(recorded, 8)).toEqual([
      { step: 5, session: "T1", row: "x", value: 11, status: "committed" },
    ]);
    const anomaly = run("postgresql", "REPEATABLE READ", "read-only-anomaly");
    expect(versionsAt(anomaly, 11).map((version) => `${version.row}=${version.value}`)).toEqual([
      "y=20",
      "x=-11",
    ]);
  });

  it("loops the first-updater-wins run on the card", () => {
    const frame = simulate(THUMBNAIL.params, THUMBNAIL.stepCount);
    expect(frame.outcome).toBe("waited-aborted");
    expect(frame.readView).toBe("transaction");
    expect(frame.snapshots).toEqual([
      { session: "T1", takenAtStep: 3 },
      { session: "T2", takenAtStep: 4 },
    ]);
    expect(frame.sessions.map((session) => session.state)).toEqual(["committed", "aborted"]);
    expect(simulate(THUMBNAIL.params, 6).sessions.map((session) => session.state)).toEqual([
      "active",
      "waiting",
    ]);
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL.stepMs * 4)).toBe(4);
    expect(thumbnailCursor(THUMBNAIL.periodMs - 1)).toBe(THUMBNAIL.stepCount);
    expect(thumbnailCursor(THUMBNAIL.stillAtMs)).toBe(THUMBNAIL.stepCount);
    expect(runFor(THUMBNAIL.params).steps).toHaveLength(THUMBNAIL.stepCount);
  });
});
