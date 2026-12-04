import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DATABASES,
  findRun,
  ISOLATIONS,
  MODES,
  NO_ROW,
  outcomeOf,
  STEP_COUNT,
  stepView,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  tickAt,
  type Database,
  type Isolation,
  type Mode,
} from "@/entities/pattern/catalog/non-repeatable-read/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/non-repeatable-read/verifiedRuns";

// Vitest runs from site/; the recorded runs are copied from the project's research folder.
const RESULTS = resolve(process.cwd(), "evidence/verify/non-repeatable-read/results.tsv");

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

const run = (db: Database, isolation: Isolation, mode: Mode) =>
  findRun(VERIFIED, { db, isolation, mode });
const reads = (db: Database, isolation: Isolation, mode: Mode) =>
  tickAt(run(db, isolation, mode), STEP_COUNT).reads.map((read) => read.value ?? read.error);
const outcome = (db: Database, isolation: Isolation, mode: Mode) =>
  outcomeOf(run(db, isolation, mode));

describe("non-repeatable read model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per database, isolation level and mode", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(DATABASES.length * ISOLATIONS.length * MODES.length);
    expect(VERIFIED.date).toBe(rows[0]?.date);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = run(row.db as Database, row.isolation as Isolation, row.mode as Mode);
      expect(recorded.image, row.run_id).toBe(row.image);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toEqual({ result: row.result, value: row.value });
        // The recorder judged only T1's reads; the model splits "repeatable" by T2's wait.
        const judged = { "non-repeatable": "non-repeatable", aborted: "aborted" }[row.result ?? ""];
        if (judged) expect(outcomeOf(recorded), row.run_id).toBe(judged);
        else expect(["blocked", "snapshot"], row.run_id).toContain(outcomeOf(recorded));
        continue;
      }
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        value: row.value,
        affected: row.affected ? Number(row.affected) : null,
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: row.finished_at_step ? Number(row.finished_at_step) : null,
        committed: row.committed,
      });
    }
  });

  it("recorded errors only for PostgreSQL REPEATABLE READ and SERIALIZABLE FOR UPDATE after the change", () => {
    const failed = VERIFIED.runs
      .filter((recorded) => recorded.steps.some((step) => step.result.startsWith("error")))
      .map((recorded) => `${recorded.db} ${recorded.isolation} ${recorded.mode}`);
    expect(failed).toEqual([
      "postgresql REPEATABLE READ plain-then-for-update",
      "postgresql SERIALIZABLE plain-then-for-update",
    ]);
  });
});

describe("non-repeatable read outcomes (pinned from the recorded runs)", () => {
  it("READ UNCOMMITTED and READ COMMITTED show T2's change to T1's second read in both databases", () => {
    for (const db of DATABASES)
      for (const isolation of ["READ UNCOMMITTED", "READ COMMITTED"] as const) {
        expect(reads(db, isolation, "update")).toEqual(["100", "120"]);
        expect(reads(db, isolation, "delete")).toEqual(["100", NO_ROW]);
        expect(reads(db, isolation, "plain-then-for-update")).toEqual(["100", "120"]);
      }
  });

  it("FOR SHARE on the first read makes T2's write wait until T1 commits, at every level", () => {
    for (const db of DATABASES)
      for (const isolation of ISOLATIONS) {
        const recorded = run(db, isolation, "for-share");
        expect(outcomeOf(recorded)).toBe("blocked");
        expect(recorded.steps[3]).toMatchObject({ result: "ok-after-wait", finishedAtStep: 7 });
        expect(reads(db, isolation, "for-share")).toEqual(["100", "100"]);
      }
  });

  it("REPEATABLE READ plain SELECTs read 100 twice without blocking T2 in both databases", () => {
    for (const db of DATABASES)
      for (const mode of ["update", "delete"] as const) {
        expect(outcome(db, "REPEATABLE READ", mode)).toBe("snapshot");
        expect(reads(db, "REPEATABLE READ", mode)).toEqual(["100", "100"]);
      }
  });

  it("a FOR UPDATE after the change: InnoDB REPEATABLE READ reads 120, PostgreSQL fails with 40001", () => {
    expect(reads("mysql", "REPEATABLE READ", "plain-then-for-update")).toEqual(["100", "120"]);
    for (const isolation of ["REPEATABLE READ", "SERIALIZABLE"] as const) {
      expect(outcome("postgresql", isolation, "plain-then-for-update")).toBe("aborted");
      expect(run("postgresql", isolation, "plain-then-for-update").steps[5]).toMatchObject({
        result: "error",
        sqlstate: "40001",
        message: "could not serialize access due to concurrent update",
      });
    }
  });

  it("InnoDB SERIALIZABLE blocks T2's write in every mode, and PostgreSQL SERIALIZABLE never does", () => {
    for (const mode of MODES) {
      expect(run("mysql", "SERIALIZABLE", mode).steps[3]?.finishedAtStep).toBe(7);
      expect(reads("mysql", "SERIALIZABLE", mode)).toEqual(["100", "100"]);
    }
    for (const mode of ["update", "delete", "plain-then-for-update"] as const)
      expect(run("postgresql", "SERIALIZABLE", mode).steps[3]?.finishedAtStep).toBeNull();
  });
});

describe("non-repeatable read replay", () => {
  it("shows T2's uncommitted 120, then the committed one, then T1's changed read", () => {
    const recorded = run("postgresql", "READ COMMITTED", "update");
    expect(tickAt(recorded, 3)).toMatchObject({
      committed: "100",
      uncommitted: null,
      reads: [{ step: 3, value: "100", changed: false, error: null }],
    });
    expect(tickAt(recorded, 4)).toMatchObject({ committed: "100", uncommitted: "120" });
    expect(tickAt(recorded, 5)).toMatchObject({
      committed: "120",
      uncommitted: null,
      sessions: { T2: "committed" },
    });
    expect(tickAt(recorded, 6).reads[1]).toEqual({
      step: 6,
      value: "120",
      changed: true,
      error: null,
    });
    expect(tickAt(recorded, STEP_COUNT).outcome).toBe("non-repeatable");
  });

  it("marks T2 as waiting while T1 holds its shared lock", () => {
    const recorded = run("mysql", "SERIALIZABLE", "update");
    const write = recorded.steps[3];
    if (!write) throw new Error("missing step 4");
    expect(stepView(write, 3, 6)).toEqual({ kind: "waiting" });
    expect(tickAt(recorded, 6)).toMatchObject({ sessions: { T1: "active", T2: "waiting" } });
    expect(tickAt(recorded, STEP_COUNT)).toMatchObject({
      sessions: { T1: "committed", T2: "committed" },
      committed: "120",
    });
  });

  it("loops the PostgreSQL READ COMMITTED update on the card", () => {
    expect(THUMBNAIL_KEY).toEqual({
      db: "postgresql",
      isolation: "READ COMMITTED",
      mode: "update",
    });
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stepMs * 6)).toBe(6);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.periodMs - 1)).toBe(STEP_COUNT);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stillAtMs)).toBe(STEP_COUNT);
  });
});
