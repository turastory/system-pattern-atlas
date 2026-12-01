import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  contendedStep,
  DEFAULT_ISOLATION,
  durationMs,
  errorScope,
  findRun,
  isolationsFor,
  longestWaitMs,
  outcomeOf,
  type Database,
  type Isolation,
  type Scenario,
  SCENARIOS,
  sessionState,
  sessionStateAt,
  stepView,
  stepViewAt,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailClock,
} from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/pessimistic-locking/verifiedRuns";

// Vitest runs from site/; the recorded runs live in the project's research folder.
const RESULTS = resolve(process.cwd(), "../research/verify/pessimistic-locking/results.tsv");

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

const run = (db: Database, scenario: Scenario, isolation: Isolation = DEFAULT_ISOLATION[db]) =>
  findRun(VERIFIED, { db, scenario, isolation });

describe("pessimistic locking model matches results.tsv", () => {
  const rows = readResults();

  it("has every recorded run", () => {
    expect(VERIFIED.runs).toHaveLength(new Set(rows.map((row) => row.run_id)).size);
    expect(VERIFIED.runs).toHaveLength(21);
    expect(VERIFIED.date).toBe(rows[0]?.date);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = findRun(VERIFIED, {
        db: row.db as Database,
        scenario: row.scenario as Scenario,
        isolation: row.isolation as Isolation,
      });
      expect(recorded.image, row.run_id).toBe(row.image);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toBe(row.rows);
        continue;
      }
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        rows: row.rows,
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        issuedMs: Number(row.issued_ms),
        waitedMs: Number(row.waited_ms),
        finishedAtStep: row.finished_at_step === "" ? null : Number(row.finished_at_step),
      });
    }
  });

  it("records every scenario on both databases at their default level", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      for (const scenario of SCENARIOS) {
        expect(isolationsFor(VERIFIED, db, scenario)[0], `${db} ${scenario}`).toBe(
          DEFAULT_ISOLATION[db],
        );
      }
    }
  });
});

describe("pessimistic locking outcomes (pinned from the recorded runs)", () => {
  it("FOR UPDATE makes T2 wait for T1's commit, then read T1's write", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      const recorded = run(db, "wait");
      expect(outcomeOf(recorded), db).toBe("waited");
      expect(contendedStep(recorded).rows).toBe("id=1 balance=70");
      // T1 held the lock for HOLD_MS after T2 asked, plus the scheduling around it.
      expect(contendedStep(recorded).waitedMs).toBeGreaterThanOrEqual(1500);
      expect(recorded.final).toBe("balance=40");
    }
    expect(run("mysql", "wait", "READ COMMITTED").final).toBe("balance=40");
  });

  it("PostgreSQL REPEATABLE READ waits, then fails with 40001 instead of reading the new row", () => {
    const recorded = run("postgresql", "wait", "REPEATABLE READ");
    expect(outcomeOf(recorded)).toBe("serialization-failure");
    expect(contendedStep(recorded).message).toBe(
      "could not serialize access due to concurrent update",
    );
    expect(recorded.final).toBe("balance=70");
  });

  it("NOWAIT fails at once with 55P03 or 3572", () => {
    const pg = contendedStep(run("postgresql", "nowait"));
    expect([pg.sqlstate, pg.message]).toEqual([
      "55P03",
      'could not obtain lock on row in relation "accounts"',
    ]);
    const my = contendedStep(run("mysql", "nowait"));
    expect([my.errorCode, my.message]).toEqual([
      "3572",
      "Statement aborted because lock(s) could not be acquired immediately and NOWAIT is set.",
    ]);
    for (const step of [pg, my]) expect(step.waitedMs).toBeLessThan(100);
  });

  it("a lock wait limit fails after 1 s; only PostgreSQL aborts the whole transaction", () => {
    const pg = run("postgresql", "lock-timeout");
    expect(outcomeOf(pg)).toBe("timeout");
    expect(contendedStep(pg)).toMatchObject({ sqlstate: "55P03", waitedMs: 1000 });
    expect(contendedStep(pg).message).toBe("canceling statement due to lock timeout");
    expect(pg.steps[5]).toMatchObject({ action: "read", result: "error", sqlstate: "25P02" });

    const my = run("mysql", "lock-timeout");
    expect(contendedStep(my)).toMatchObject({ errorCode: "1205", waitedMs: 1000 });
    expect(contendedStep(my).message).toBe(
      "Lock wait timeout exceeded; try restarting transaction",
    );
    expect(my.steps[5]).toMatchObject({ action: "read", result: "ok", rows: "balance=100" });
    expect(errorScope("mysql", contendedStep(my))).toBe("statement");
    expect(sessionState(my, "T2", 6)).toBe("active");
    expect(sessionState(pg, "T2", 6)).toBe("failed");
  });

  it("SKIP LOCKED hands T2 the next job without waiting", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      const recorded = run(db, "skip-locked");
      expect(outcomeOf(recorded), db).toBe("skipped-to-next");
      expect(contendedStep(recorded).rows).toBe("id=2");
      expect(recorded.final).toBe("id=1 status=done,id=2 status=done,id=3 status=queued");
    }
  });

  it("on InnoDB REPEATABLE READ, T2's UPDATE of its own job still waits for T1; not at READ COMMITTED", () => {
    const rr = run("mysql", "skip-locked");
    expect(rr.steps[5]).toMatchObject({ session: "T2", action: "write", finishedAtStep: 7 });
    expect(rr.steps[5]?.waitedMs).toBeGreaterThanOrEqual(300);
    expect(longestWaitMs(run("mysql", "skip-locked", "READ COMMITTED"))).toBe(0);
    expect(longestWaitMs(run("postgresql", "skip-locked"))).toBe(0);
  });

  it("a queue without SKIP LOCKED: T2 waits, then PostgreSQL gives it job 2 and InnoDB REPEATABLE READ deadlocks", () => {
    const pg = run("postgresql", "queue-for-update");
    expect(outcomeOf(pg)).toBe("waited");
    expect(contendedStep(pg).rows).toBe("id=2");

    const rr = run("mysql", "queue-for-update");
    expect(outcomeOf(rr)).toBe("deadlock");
    expect(contendedStep(rr)).toMatchObject({ sqlstate: "40001", errorCode: "1213" });
    expect(rr.steps[6]?.result).toBe("skipped");
    expect(rr.final).toBe("id=1 status=done,id=2 status=queued,id=3 status=queued");

    const rc = run("mysql", "queue-for-update", "READ COMMITTED");
    expect(outcomeOf(rc)).toBe("waited");
    expect(contendedStep(rc).rows).toBe("id=2");
  });

  it("FOR SHARE lets both read at once; the UPDATE waits for the other share lock", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      const recorded = run(db, "for-share");
      expect(outcomeOf(recorded), db).toBe("granted");
      expect(recorded.steps[4]).toMatchObject({
        session: "T2",
        action: "write",
        finishedAtStep: 6,
      });
      expect(longestWaitMs(recorded)).toBeGreaterThanOrEqual(1500);
    }
  });

  it("without an index InnoDB REPEATABLE READ locks bob's row too; PostgreSQL and the other runs don't", () => {
    expect(outcomeOf(run("mysql", "scope-no-index"))).toBe("nowait-error");
    expect(outcomeOf(run("mysql", "scope-no-index", "READ COMMITTED"))).toBe("granted");
    expect(outcomeOf(run("mysql", "scope-index"))).toBe("granted");
    expect(outcomeOf(run("postgresql", "scope-no-index"))).toBe("granted");
    expect(outcomeOf(run("postgresql", "scope-index"))).toBe("granted");
  });
});

describe("replaying a run", () => {
  const recorded = findRun(VERIFIED, THUMBNAIL_KEY);

  it("steps through the wait by step count", () => {
    expect(stepView(recorded.steps[3]!, 3, 4)).toEqual({ kind: "waiting" });
    expect(sessionState(recorded, "T2", 4)).toBe("waiting");
    expect(sessionState(recorded, "T1", 5)).toBe("active");
    expect(stepView(recorded.steps[3]!, 3, 6)).toEqual({ kind: "done", waitedMs: 1910 });
    expect(sessionState(recorded, "T1", 6)).toBe("committed");
    expect(sessionState(recorded, "T2", 8)).toBe("committed");
  });

  it("steps through the wait on the recorded clock", () => {
    const lock = recorded.steps[3]!;
    expect(stepViewAt(lock, 100)).toEqual({ kind: "pending" });
    expect(stepViewAt(lock, 1160)).toEqual({ kind: "waiting", elapsedMs: 1000 });
    expect(sessionStateAt(recorded, "T2", 1160)).toBe("waiting");
    expect(stepViewAt(lock, 2100)).toEqual({ kind: "done", waitedMs: 1910 });
    expect(sessionStateAt(recorded, "T2", 2100)).toBe("active");
  });

  it("plays the thumbnail loop over the whole recorded run", () => {
    expect(durationMs(recorded)).toBe(THUMBNAIL_SCENARIO.runMs);
    expect(thumbnailClock(0)).toBe(0);
    expect(thumbnailClock(THUMBNAIL_SCENARIO.periodMs)).toBe(THUMBNAIL_SCENARIO.runMs);
    expect(sessionStateAt(recorded, "T2", thumbnailClock(THUMBNAIL_SCENARIO.stillAtMs))).toBe(
      "committed",
    );
    expect(recorded.final).toBe("balance=40");
  });
});
