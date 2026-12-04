import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DATABASES,
  findRun,
  ISOLATIONS,
  MODES,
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
} from "@/entities/pattern/catalog/dirty-read/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/dirty-read/verifiedRuns";

// Vitest runs from site/; the recorded runs are copied from the project's research folder.
const RESULTS = resolve(process.cwd(), "evidence/verify/dirty-read/results.tsv");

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
  tickAt(run(db, isolation, mode), STEP_COUNT).reads.map((read) => read.value);

describe("dirty read model matches results.tsv", () => {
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
        expect(outcomeOf(recorded), row.run_id).toBe(row.result);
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

  it("recorded no errors", () => {
    for (const recorded of VERIFIED.runs)
      expect(recorded.steps.every((step) => step.result.startsWith("ok"))).toBe(true);
  });
});

describe("dirty read outcomes (pinned from the recorded runs)", () => {
  it("InnoDB READ UNCOMMITTED reads T1's uncommitted 0, whether T1 then rolls back or commits", () => {
    expect(outcomeOf(run("mysql", "READ UNCOMMITTED", "rollback"))).toBe("dirty");
    expect(reads("mysql", "READ UNCOMMITTED", "rollback")).toEqual(["0", "1"]);
    expect(outcomeOf(run("mysql", "READ UNCOMMITTED", "commit"))).toBe("dirty");
  });

  it("PostgreSQL reads committed stock at every level, READ UNCOMMITTED included", () => {
    for (const isolation of ISOLATIONS)
      for (const mode of MODES) {
        expect(outcomeOf(run("postgresql", isolation, mode))).toBe("committed-only");
        expect(reads("postgresql", isolation, mode)[0]).toBe("1");
      }
  });

  it("InnoDB READ COMMITTED and REPEATABLE READ read the committed 1 without waiting", () => {
    for (const isolation of ["READ COMMITTED", "REPEATABLE READ"] as const)
      for (const mode of MODES)
        expect(outcomeOf(run("mysql", isolation, mode))).toBe("committed-only");
  });

  it("InnoDB SERIALIZABLE makes T2's SELECT wait until T1 ends", () => {
    for (const mode of MODES) {
      const recorded = run("mysql", "SERIALIZABLE", mode);
      expect(outcomeOf(recorded)).toBe("blocked");
      expect(recorded.steps[3]).toMatchObject({ result: "ok-after-wait", finishedAtStep: 5 });
    }
    expect(reads("mysql", "SERIALIZABLE", "rollback")).toEqual(["1", "1"]);
    expect(reads("mysql", "SERIALIZABLE", "commit")).toEqual(["0", "0"]);
  });

  it("after T1 commits, READ COMMITTED reads 1 then 0 and REPEATABLE READ reads 1 twice", () => {
    for (const db of DATABASES) {
      expect(reads(db, "READ COMMITTED", "commit")).toEqual(["1", "0"]);
      expect(reads(db, "REPEATABLE READ", "commit")).toEqual(["1", "1"]);
    }
  });
});

describe("dirty read replay", () => {
  it("shows T1's uncommitted 0 until T1 ends, then the committed stock", () => {
    const recorded = run("mysql", "READ UNCOMMITTED", "rollback");
    expect(tickAt(recorded, 2)).toMatchObject({ uncommitted: null, committed: "1", reads: [] });
    expect(tickAt(recorded, 4)).toMatchObject({
      sessions: { T1: "active", T2: "active" },
      uncommitted: "0",
      committed: "1",
      reads: [{ step: 4, value: "0", dirty: true, waited: false }],
    });
    expect(tickAt(recorded, 5)).toMatchObject({
      sessions: { T1: "rolled-back" },
      uncommitted: null,
    });
    expect(tickAt(recorded, STEP_COUNT).outcome).toBe("dirty");
  });

  it("marks the InnoDB SERIALIZABLE read as waiting until step 5", () => {
    const recorded = run("mysql", "SERIALIZABLE", "rollback");
    const read = recorded.steps[3];
    if (!read) throw new Error("missing step 4");
    expect(stepView(read, 3, 4)).toEqual({ kind: "waiting" });
    expect(tickAt(recorded, 4).sessions.T2).toBe("waiting");
    expect(stepView(read, 3, 5)).toEqual({ kind: "done", waited: true, finishedAtStep: 5 });
  });

  it("loops the InnoDB READ UNCOMMITTED rollback on the card", () => {
    expect(THUMBNAIL_KEY).toEqual({ db: "mysql", isolation: "READ UNCOMMITTED", mode: "rollback" });
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stepMs * 4)).toBe(4);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.periodMs - 1)).toBe(STEP_COUNT);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stillAtMs)).toBe(STEP_COUNT);
  });
});
