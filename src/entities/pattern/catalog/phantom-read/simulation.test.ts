import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DATABASES,
  findRun,
  INSERTED_ID,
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
} from "@/entities/pattern/catalog/phantom-read/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/phantom-read/verifiedRuns";

// Vitest runs from site/; the recorded runs live in the project's research folder.
const RESULTS = resolve(process.cwd(), "../research/verify/phantom-read/results.tsv");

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

const ids = (cell: string | undefined) => (cell ? cell.split(",").map(Number) : []);
const run = (db: Database, isolation: Isolation, mode: Mode) =>
  findRun(VERIFIED, { db, isolation, mode });
const outcome = (db: Database, isolation: Isolation, mode: Mode) =>
  outcomeOf(run(db, isolation, mode));
/** T1's reads (steps 3, 6 when it is a read, 7) as returned. */
const t1Reads = (db: Database, isolation: Isolation, mode: Mode) =>
  tickAt(run(db, isolation, mode), STEP_COUNT)
    .t1.filter((result) => result.action === "read")
    .map((result) => result.ids);

describe("phantom read model matches results.tsv", () => {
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
        expect(recorded.final, row.run_id).toEqual({
          result: row.result,
          ids: ids(row.ids),
          settled: row.message === "settled=none" ? [] : ids(row.message?.replace("settled=", "")),
        });
        expect(outcomeOf(recorded) === "phantom", row.run_id).toBe(row.result === "phantom");
        continue;
      }
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        ids: row.action === "read" && row.result?.startsWith("ok") ? ids(row.ids) : null,
        affected: row.affected ? Number(row.affected) : null,
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: row.finished_at_step ? Number(row.finished_at_step) : null,
        committed: ids(row.committed),
      });
    }
  });

  it("recorded no errors: phantoms are prevented by snapshots or lock waits, not aborts", () => {
    for (const recorded of VERIFIED.runs) {
      expect(recorded.steps.every((step) => !step.result.startsWith("error"))).toBe(true);
    }
  });
});

describe("phantom read outcomes (pinned from the recorded runs)", () => {
  it("READ COMMITTED shows the new order to every later read in both databases", () => {
    for (const db of DATABASES) {
      for (const mode of MODES) expect(outcome(db, "READ COMMITTED", mode)).toBe("phantom");
      expect(t1Reads(db, "READ COMMITTED", "plain")).toEqual([
        [1, 2],
        [1, 2, 4],
        [1, 2, 4],
      ]);
    }
  });

  it("PostgreSQL REPEATABLE READ and SERIALIZABLE hide it from every statement, FOR UPDATE and UPDATE included", () => {
    for (const isolation of ["REPEATABLE READ", "SERIALIZABLE"] as const) {
      for (const mode of MODES) {
        expect(outcome("postgresql", isolation, mode)).toBe("hidden");
        expect(run("postgresql", isolation, mode).steps[3]?.finishedAtStep).toBeNull();
      }
      const update = run("postgresql", isolation, "update");
      expect(update.steps[5]).toMatchObject({ action: "update", affected: 2 });
      expect(update.final).toEqual({ result: "stable", ids: [1, 2, 4], settled: [1, 2] });
    }
  });

  it("InnoDB REPEATABLE READ: plain reads keep the snapshot, a later locking read sees the new row", () => {
    expect(outcome("mysql", "REPEATABLE READ", "plain")).toBe("hidden");
    expect(outcome("mysql", "REPEATABLE READ", "plain-then-for-update")).toBe("phantom");
    // The plain read after the FOR UPDATE goes back to the snapshot.
    expect(t1Reads("mysql", "REPEATABLE READ", "plain-then-for-update")).toEqual([
      [1, 2],
      [1, 2, 4],
      [1, 2],
    ]);
  });

  it("InnoDB REPEATABLE READ: an UPDATE on the range changes the row the SELECT didn't see, which then shows up", () => {
    const recorded = run("mysql", "REPEATABLE READ", "update");
    expect(outcomeOf(recorded)).toBe("phantom");
    expect(recorded.steps[5]).toMatchObject({ action: "update", affected: 3 });
    expect(t1Reads("mysql", "REPEATABLE READ", "update")).toEqual([
      [1, 2],
      [1, 2, 4],
    ]);
    expect(recorded.final?.settled).toEqual([1, 2, INSERTED_ID]);
  });

  it("InnoDB next-key locks block the INSERT until T1 commits: FOR UPDATE at REPEATABLE READ, every read at SERIALIZABLE", () => {
    const blocked = [
      run("mysql", "REPEATABLE READ", "for-update"),
      ...MODES.map((mode) => run("mysql", "SERIALIZABLE", mode)),
    ];
    for (const recorded of blocked) {
      expect(outcomeOf(recorded)).toBe("blocked");
      expect(recorded.steps[3]).toMatchObject({
        action: "insert",
        result: "ok-after-wait",
        finishedAtStep: 8,
      });
    }
    // At READ COMMITTED InnoDB takes no gap locks, so the same FOR UPDATE does not block it.
    expect(run("mysql", "READ COMMITTED", "for-update").steps[3]?.finishedAtStep).toBeNull();
  });
});

describe("phantom read replay", () => {
  it("shows the blocked INSERT waiting and the range unchanged until T1 commits", () => {
    const recorded = run("mysql", "REPEATABLE READ", "for-update");
    const insert = recorded.steps[3];
    if (!insert) throw new Error("missing step 4");
    expect(stepView(insert, 3, 4)).toEqual({ kind: "waiting" });
    expect(stepView(insert, 3, 8)).toEqual({ kind: "done", waited: true, finishedAtStep: 8 });
    expect(tickAt(recorded, 6)).toMatchObject({
      sessions: { T1: "active", T2: "waiting" },
      committed: [1, 2],
    });
    expect(tickAt(recorded, STEP_COUNT)).toMatchObject({
      sessions: { T1: "committed", T2: "committed" },
      committed: [1, 2, 4],
      outcome: "blocked",
    });
  });

  it("exposes T1's results per tick with the phantom flag", () => {
    const recorded = run("postgresql", "READ COMMITTED", "plain");
    expect(tickAt(recorded, 0)).toMatchObject({ t1: [], committed: [1, 2], outcome: null });
    expect(tickAt(recorded, 5)).toMatchObject({
      sessions: { T1: "active", T2: "committed" },
      committed: [1, 2, 4],
    });
    expect(tickAt(recorded, 6).t1).toEqual([
      { step: 3, action: "read", ids: [1, 2], affected: null, phantom: false },
      { step: 6, action: "read", ids: [1, 2, 4], affected: null, phantom: true },
    ]);
  });

  it("loops the InnoDB UPDATE case on the card: read 1,2, update 3 rows, then read 1,2,4", () => {
    const thumb = findRun(VERIFIED, THUMBNAIL_KEY);
    expect(tickAt(thumb, STEP_COUNT).t1).toEqual([
      { step: 3, action: "read", ids: [1, 2], affected: null, phantom: false },
      { step: 6, action: "update", ids: null, affected: 3, phantom: true },
      { step: 7, action: "read", ids: [1, 2, 4], affected: null, phantom: true },
    ]);
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stepMs * 3)).toBe(3);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.periodMs - 1)).toBe(STEP_COUNT);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stillAtMs)).toBe(STEP_COUNT);
  });
});
