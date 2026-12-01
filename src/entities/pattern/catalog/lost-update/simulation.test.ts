import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DATABASES,
  findRun,
  firstError,
  FIXES,
  ISOLATIONS,
  outcomeOf,
  STEP_COUNT,
  stepView,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  tickAt,
  type Database,
  type Fix,
  type Isolation,
} from "@/entities/pattern/catalog/lost-update/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/lost-update/verifiedRuns";

// Vitest runs from site/; the recorded runs live in the project's research folder.
const RESULTS = resolve(process.cwd(), "../research/verify/lost-update/results.tsv");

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

const numberOrNull = (cell: string | undefined) => (cell ? Number(cell) : null);
const run = (db: Database, isolation: Isolation, fix: Fix) =>
  findRun(VERIFIED, { db, isolation, fix });

describe("lost update model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per database, isolation level and fix", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(DATABASES.length * ISOLATIONS.length * FIXES.length);
    expect(VERIFIED.date).toBe(rows[0]?.date);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = run(row.db as Database, row.isolation as Isolation, row.fix as Fix);
      expect(recorded.image, row.run_id).toBe(row.image);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toEqual({
          invariant: row.result,
          counter: Number(row.value),
          increments: Number(row.affected),
        });
        continue;
      }
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        value: numberOrNull(row.value),
        affected: numberOrNull(row.affected),
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: numberOrNull(row.finished_at_step),
        committed: Number(row.committed),
      });
    }
  });
});

describe("lost update outcomes (pinned from the recorded runs)", () => {
  it("plain read-then-write loses an increment at READ COMMITTED in both databases", () => {
    for (const db of DATABASES) {
      expect(outcomeOf(run(db, "READ COMMITTED", "plain"))).toBe("lost");
      expect(run(db, "READ COMMITTED", "plain").final).toEqual({
        invariant: "lost",
        counter: 1,
        increments: 2,
      });
    }
  });

  it("InnoDB REPEATABLE READ does not detect it; PostgreSQL REPEATABLE READ aborts T2 with 40001", () => {
    expect(outcomeOf(run("mysql", "REPEATABLE READ", "plain"))).toBe("lost");
    const pg = run("postgresql", "REPEATABLE READ", "plain");
    expect(outcomeOf(pg)).toBe("aborted");
    expect(firstError(pg)).toMatchObject({
      step: 6,
      session: "T2",
      action: "write",
      result: "error-after-wait",
      finishedAtStep: 7,
      sqlstate: "40001",
      message: "could not serialize access due to concurrent update",
    });
  });

  it("an atomic UPDATE keeps both increments except where the level itself aborts T2", () => {
    for (const db of DATABASES) expect(outcomeOf(run(db, "READ COMMITTED", "atomic"))).toBe("both");
    expect(outcomeOf(run("mysql", "REPEATABLE READ", "atomic"))).toBe("both");
    // PostgreSQL REPEATABLE READ and SERIALIZABLE reject even value = value + 1.
    for (const isolation of ["REPEATABLE READ", "SERIALIZABLE"] as const) {
      expect(firstError(run("postgresql", isolation, "atomic"))).toMatchObject({
        step: 6,
        sqlstate: "40001",
      });
    }
    expect(run("mysql", "READ COMMITTED", "atomic").final?.counter).toBe(2);
  });

  it("FOR UPDATE makes T2 wait and read 1 in InnoDB (all levels) and PostgreSQL READ COMMITTED", () => {
    const waited = [
      run("postgresql", "READ COMMITTED", "for-update"),
      ...ISOLATIONS.map((isolation) => run("mysql", isolation, "for-update")),
    ];
    for (const recorded of waited) {
      expect(outcomeOf(recorded)).toBe("both");
      expect(recorded.steps[3]).toMatchObject({
        session: "T2",
        action: "read",
        result: "ok-after-wait",
        value: 1,
        finishedAtStep: 7,
      });
      expect(recorded.final?.counter).toBe(2);
    }
    for (const isolation of ["REPEATABLE READ", "SERIALIZABLE"] as const) {
      expect(firstError(run("postgresql", isolation, "for-update"))).toMatchObject({
        step: 4,
        action: "read",
        sqlstate: "40001",
      });
    }
  });

  it("the version check matches no row for T2 at READ COMMITTED and InnoDB REPEATABLE READ", () => {
    for (const recorded of [
      run("postgresql", "READ COMMITTED", "version"),
      run("mysql", "READ COMMITTED", "version"),
      run("mysql", "REPEATABLE READ", "version"),
    ]) {
      expect(outcomeOf(recorded)).toBe("conflict");
      expect(recorded.steps[5]).toMatchObject({ affected: 0, result: "ok-after-wait" });
      expect(recorded.final).toEqual({ invariant: "held", counter: 1, increments: 1 });
    }
  });

  it("InnoDB SERIALIZABLE turns plain reads into shared locks, so the two writes deadlock", () => {
    for (const fix of ["plain", "atomic", "version"] as const) {
      const recorded = run("mysql", "SERIALIZABLE", fix);
      expect(outcomeOf(recorded)).toBe("aborted");
      expect(recorded.steps[4]).toMatchObject({ result: "ok-after-wait", finishedAtStep: 6 });
      expect(firstError(recorded)).toMatchObject({
        step: 6,
        session: "T2",
        errorCode: "1213",
        sqlstate: "40001",
      });
    }
  });

  it("no run that ends held has a lost increment, and only plain runs lose one", () => {
    for (const recorded of VERIFIED.runs) {
      const lost = recorded.final?.invariant === "lost";
      expect(lost, `${recorded.db} ${recorded.isolation} ${recorded.fix}`).toBe(
        recorded.fix === "plain" &&
          (recorded.isolation === "READ COMMITTED" ||
            (recorded.db === "mysql" && recorded.isolation === "REPEATABLE READ")),
      );
    }
  });
});

describe("lost update replay", () => {
  it("shows T2's write waiting on T1's row lock until T1 commits", () => {
    const recorded = run("mysql", "REPEATABLE READ", "plain");
    const write = recorded.steps[5];
    if (!write) throw new Error("missing step 6");
    expect(stepView(write, 5, 5)).toEqual({ kind: "pending" });
    expect(stepView(write, 5, 6)).toEqual({ kind: "waiting" });
    expect(stepView(write, 5, 7)).toEqual({ kind: "done", waited: true, finishedAtStep: 7 });
    expect(tickAt(recorded, 6).sessions.T2.state).toBe("waiting");
  });

  it("exposes per-tick state: what each session read and wrote, and the committed counter", () => {
    const recorded = run("postgresql", "READ COMMITTED", "atomic");
    expect(tickAt(recorded, 0)).toMatchObject({ step: 0, committed: 0, outcome: null });
    expect(tickAt(recorded, 4).sessions).toEqual({
      T1: { state: "active", read: 0, wrote: null },
      T2: { state: "active", read: 0, wrote: null },
    });
    expect(tickAt(recorded, 5).sessions.T1.wrote).toBe(1);
    expect(tickAt(recorded, 6).sessions.T2).toEqual({ state: "waiting", read: 0, wrote: null });
    // T1 commits at step 7; T2's atomic write then adds to 1.
    expect(tickAt(recorded, 7)).toMatchObject({
      committed: 1,
      sessions: { T1: { state: "committed" }, T2: { state: "active", wrote: 2 } },
    });
    expect(tickAt(recorded, STEP_COUNT)).toMatchObject({ committed: 2, outcome: "both" });
  });

  it("marks an aborted session and leaves its write empty", () => {
    const tick = tickAt(run("postgresql", "REPEATABLE READ", "plain"), STEP_COUNT);
    expect(tick.sessions.T2).toEqual({ state: "aborted", read: 0, wrote: null });
    expect(tick.sessions.T1).toEqual({ state: "committed", read: 0, wrote: 1 });
    expect(tick).toMatchObject({ committed: 1, outcome: "aborted" });
  });

  it("loops the InnoDB default on the card: both read 0, both write 1, counter ends at 1", () => {
    const thumb = findRun(VERIFIED, THUMBNAIL_KEY);
    const end = tickAt(thumb, STEP_COUNT);
    expect(end.sessions).toEqual({
      T1: { state: "committed", read: 0, wrote: 1 },
      T2: { state: "committed", read: 0, wrote: 1 },
    });
    expect(end).toMatchObject({ committed: 1, outcome: "lost" });
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stepMs * 3)).toBe(3);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.periodMs - 1)).toBe(STEP_COUNT);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stillAtMs)).toBe(STEP_COUNT);
  });
});
