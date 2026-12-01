import { describe, expect, it } from "vitest";

import {
  DEFAULT_ISOLATION,
  durationMs,
  findRun,
  outcomeOf,
  type Database,
  type Isolation,
  type RecordedRun,
  type Scenario,
} from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import {
  committedState,
  issueClock,
  liveOutcome,
  playback,
  runTone,
  stepNote,
  stepsSent,
  storeAt,
  viewAt,
  waitLimit,
  waitSpans,
} from "@/entities/pattern/catalog/pessimistic-locking/stage";
import { VERIFIED } from "@/entities/pattern/catalog/pessimistic-locking/verifiedRuns";

const run = (db: Database, scenario: Scenario, isolation: Isolation = DEFAULT_ISOLATION[db]) =>
  findRun(VERIFIED, { db, scenario, isolation });

const label = (recorded: RecordedRun) =>
  `${recorded.db} ${recorded.scenario} ${recorded.isolation}`;

const row = (recorded: RecordedRun, clock: number, id: number) =>
  storeAt(recorded, clock).rows.find((item) => item.id === id);

describe("pessimistic locking stage matches every recorded run", () => {
  it("ends with the rows recorded, nothing uncommitted, held or waiting", () => {
    for (const recorded of VERIFIED.runs) {
      const end = storeAt(recorded, durationMs(recorded));
      expect(committedState(end), label(recorded)).toBe(recorded.final);
      expect(
        end.rows.filter((item) => item.pending || item.holders.length || item.waiters.length),
        label(recorded),
      ).toEqual([]);
      expect(end.offRow, label(recorded)).toEqual([]);
      expect(stepsSent(recorded, durationMs(recorded)), label(recorded)).toBe(
        recorded.steps.length,
      );
    }
  });

  it("ends every run with the outcome simulation.ts names", () => {
    for (const recorded of VERIFIED.runs) {
      const end = liveOutcome(recorded, durationMs(recorded));
      const expected = outcomeOf(recorded);
      expect(end.kind, label(recorded)).toBe(
        expected === "granted" && recorded.scenario === "for-share" ? "shared" : expected,
      );
    }
  });

  it("plays steps in order and every recorded wait at its real length", () => {
    for (const recorded of VERIFIED.runs) {
      const play = playback(recorded);
      const clocks = recorded.steps.map((_, index) => issueClock(recorded, index));
      expect(clocks, label(recorded)).toEqual(clocks.toSorted((a, b) => a - b));
      play.issueAt.forEach((at, index) => {
        expect(play.clockAt(at), `${label(recorded)} step ${index + 1}`).toBeCloseTo(
          clocks[index] ?? 0,
        );
        expect(play.stageAt(clocks[index] ?? 0)).toBeCloseTo(at);
      });
      expect(play.clockAt(play.endMs), label(recorded)).toBeCloseTo(durationMs(recorded));
      expect(play.clockAt(0)).toBeLessThan(0);
    }
  });
});

describe("pessimistic locking stage, per scenario", () => {
  it("FOR UPDATE: T2 waits on T1's row, then reads 70 and the balance ends at 40", () => {
    const wait = run("postgresql", "wait");
    expect(row(wait, 1000, 1)).toMatchObject({
      committed: "100",
      holders: [{ session: "T1", mode: "update", scanned: false }],
      waiters: ["T2"],
    });
    expect(liveOutcome(wait, 1000)).toEqual({ kind: "waiting", session: "T2", verb: "FOR UPDATE" });
    expect(row(wait, 2030, 1)?.pending).toEqual({ session: "T1", value: "70" });
    expect(waitSpans(wait, 1160)).toMatchObject([{ session: "T2", waitedMs: 1000, open: true }]);
    expect(waitSpans(wait, 3000)).toMatchObject([{ waitedMs: 1910, open: false }]);
    expect(liveOutcome(wait, 2100)).toMatchObject({ kind: "waited", rows: "70" });
    expect(row(wait, 2120, 1)?.pending).toEqual({ session: "T2", value: "40" });
  });

  it("NOWAIT fails at once: 55P03 on PostgreSQL, 3572 on MySQL", () => {
    expect(liveOutcome(run("postgresql", "nowait"), 200)).toMatchObject({
      kind: "nowait-error",
      code: "55P03",
    });
    expect(liveOutcome(run("mysql", "nowait"), 200)).toMatchObject({
      kind: "nowait-error",
      code: "3572",
    });
    expect(waitSpans(run("mysql", "nowait"), 2000)).toEqual([]);
  });

  it("lock_timeout cuts the wait at 1 s; PostgreSQL then refuses the next SELECT with 25P02", () => {
    const pg = run("postgresql", "lock-timeout");
    expect(waitLimit(pg, 1000)).toEqual({ session: "T2", at: 1210 });
    expect(waitSpans(pg, 5000)).toMatchObject([{ waitedMs: 1000 }]);
    expect(liveOutcome(pg, 1300)).toMatchObject({ kind: "timeout", code: "55P03" });
    const read = pg.steps[5];
    if (!read) throw new Error("missing step 6");
    expect(stepNote(read, viewAt(pg, 5, 1800))).toEqual({ kind: "error", code: "25P02" });
    const mysql = run("mysql", "lock-timeout");
    const mysqlRead = mysql.steps[5];
    if (!mysqlRead) throw new Error("missing step 6");
    expect(stepNote(mysqlRead, viewAt(mysql, 5, 1800))).toEqual({ kind: "rows", text: "100" });
  });

  it("SKIP LOCKED gives the two workers jobs 1 and 2 without a wait, except InnoDB REPEATABLE READ's UPDATE", () => {
    const pg = run("postgresql", "skip-locked");
    expect(storeAt(pg, 1000).rows.map((item) => item.holders.map((hold) => hold.session))).toEqual([
      ["T1"],
      ["T2"],
      [],
    ]);
    expect(runTone(pg)).toBe("on");
    const innodb = run("mysql", "skip-locked", "REPEATABLE READ");
    expect(storeAt(innodb, 1900).offRow).toEqual(["T2"]);
    expect(liveOutcome(innodb, 1900)).toMatchObject({ kind: "waiting", verb: "UPDATE" });
    expect(liveOutcome(innodb, 3000)).toMatchObject({
      kind: "skipped-to-next",
      rows: "id=2",
      laterWaitMs: 360,
    });
    expect(runTone(innodb)).toBe("block");
    expect(runTone(run("mysql", "skip-locked", "READ COMMITTED"))).toBe("on");
  });

  it("plain FOR UPDATE on the queue: InnoDB REPEATABLE READ deadlocks (1213), READ COMMITTED takes job 2", () => {
    const innodb = run("mysql", "queue-for-update", "REPEATABLE READ");
    expect(row(innodb, 1000, 1)?.waiters).toEqual(["T2"]);
    expect(liveOutcome(innodb, 2050)).toMatchObject({ kind: "deadlock", code: "1213" });
    expect(liveOutcome(run("mysql", "queue-for-update", "READ COMMITTED"), 2100)).toMatchObject({
      kind: "waited",
      rows: "id=2",
    });
  });

  it("FOR SHARE: both hold the row; T2's UPDATE waits for T1", () => {
    const share = run("postgresql", "for-share");
    expect(row(share, 1000, 1)).toMatchObject({
      holders: [
        { session: "T1", mode: "share" },
        { session: "T2", mode: "share" },
      ],
      waiters: ["T2"],
    });
    expect(liveOutcome(share, 3000)).toMatchObject({ kind: "shared", laterWaitMs: 1850 });
  });

  it("InnoDB REPEATABLE READ without an index also locks bob's row; with one, or in PostgreSQL, it doesn't", () => {
    const scanned = run("mysql", "scope-no-index", "REPEATABLE READ");
    expect(row(scanned, 150, 2)?.holders).toEqual([
      { session: "T1", mode: "update", scanned: true },
    ]);
    expect(liveOutcome(scanned, 200)).toMatchObject({ kind: "nowait-error", code: "3572" });
    for (const free of [
      run("mysql", "scope-no-index", "READ COMMITTED"),
      run("mysql", "scope-index"),
      run("postgresql", "scope-no-index"),
    ]) {
      expect(row(free, 150, 2)?.holders, label(free)).toEqual([]);
      expect(row(free, 200, 2)?.holders, label(free)).toEqual([
        { session: "T2", mode: "update", scanned: false },
      ]);
      expect(liveOutcome(free, 200).kind, label(free)).toBe("granted");
    }
  });

  it("keeps a skipped write unsent until the error that skipped it", () => {
    const pg = run("postgresql", "wait", "REPEATABLE READ");
    expect(issueClock(pg, 6)).toBe(2120);
    expect(viewAt(pg, 6, 1000)).toEqual({ kind: "pending" });
    expect(viewAt(pg, 6, 2150)).toEqual({ kind: "skipped" });
    expect(liveOutcome(pg, 2100)).toMatchObject({ kind: "serialization-failure", code: "40001" });
  });
});
