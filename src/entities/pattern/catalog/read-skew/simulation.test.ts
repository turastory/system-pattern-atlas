import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  firstError,
  outcomeOf,
  type Database,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  accountsAt,
  LEVELS,
  readerAt,
  runFor,
  SCENARIOS,
  THUMBNAIL,
  thumbnailCursor,
  type Level,
  type Scenario,
} from "@/entities/pattern/catalog/read-skew/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/read-skew/verifiedRuns";

// Vitest runs from site/; the recorded runs are copied next to it.
const RESULTS = resolve(process.cwd(), "evidence/verify/read-skew/results.tsv");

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

describe("read skew model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per database, level and scenario", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(2 * LEVELS.length * SCENARIOS.length);
    expect(VERIFIED.date).toBe(rows[0]?.date);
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
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} ${row.step}`).toEqual({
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

describe("read skew outcomes (pinned from the recorded runs)", () => {
  const sumOf = (db: Database, level: Level, scenario: Scenario) => {
    const recorded = run(db, level, scenario);
    return readerAt(recorded, recorded.steps.length).sum;
  };

  it("READ COMMITTED reads x = 50 and y = 60 on both databases", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      const recorded = run(db, "READ COMMITTED", "two-reads");
      expect(outcomeOf(recorded)).toBe("anomaly");
      expect(readerAt(recorded, 8)).toEqual({ x: 50, y: 60, sum: 110, failed: false });
    }
  });

  it("REPEATABLE READ and SERIALIZABLE read 50 and 50 on both databases", () => {
    for (const db of ["postgresql", "mysql"] as const)
      for (const level of ["REPEATABLE READ", "SERIALIZABLE"] as const)
        expect(sumOf(db, level, "two-reads"), `${db} ${level}`).toBe(100);
  });

  it("InnoDB REPEATABLE READ with a FOR SHARE second read sees 60 again", () => {
    expect(sumOf("mysql", "REPEATABLE READ", "locking-read")).toBe(110);
    expect(sumOf("mysql", "READ COMMITTED", "locking-read")).toBe(110);
    expect(sumOf("postgresql", "READ COMMITTED", "locking-read")).toBe(110);
    expect(sumOf("mysql", "SERIALIZABLE", "locking-read")).toBe(100);
  });

  it("PostgreSQL REPEATABLE READ and SERIALIZABLE fail that FOR SHARE with 40001", () => {
    for (const level of ["REPEATABLE READ", "SERIALIZABLE"] as const) {
      const recorded = run("postgresql", level, "locking-read");
      expect(firstError(recorded)).toMatchObject({
        step: 7,
        session: "T1",
        sqlstate: "40001",
        message: "could not serialize access due to concurrent update",
      });
      expect(readerAt(recorded, 8)).toMatchObject({ sum: null, failed: true });
    }
  });

  it("FOR SHARE on both rows first makes T2 wait for T1's commit at every level", () => {
    for (const db of ["postgresql", "mysql"] as const)
      for (const level of LEVELS) {
        const recorded = run(db, level, "lock-first");
        expect(outcomeOf(recorded), `${db} ${level}`).toBe("waited");
        expect(recorded.steps[4], `${db} ${level}`).toMatchObject({
          session: "T2",
          result: "ok-after-wait",
          finishedAtStep: 7,
        });
        expect(sumOf(db, level, "lock-first")).toBe(100);
      }
  });
});

describe("read skew replay", () => {
  it("shows T2's writes as pending until it commits", () => {
    const recorded = run("postgresql", "READ COMMITTED", "two-reads");
    expect(accountsAt(recorded, 5)).toEqual([
      { id: "x", committed: 50, pending: 40 },
      { id: "y", committed: 50, pending: 60 },
    ]);
    expect(accountsAt(recorded, 6)).toEqual([
      { id: "x", committed: 40, pending: null },
      { id: "y", committed: 60, pending: null },
    ]);
  });

  it("loops the READ COMMITTED run on the card and holds the 110 at the end", () => {
    const thumb = runFor(THUMBNAIL.params);
    expect(thumb.steps).toHaveLength(THUMBNAIL.stepCount);
    expect(readerAt(thumb, thumbnailCursor(THUMBNAIL.stillAtMs)).sum).toBe(110);
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL.periodMs - 1)).toBe(THUMBNAIL.stepCount);
  });
});
