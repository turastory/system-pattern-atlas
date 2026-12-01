import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  deadlockTickAt,
  INITIAL_TOTAL,
  outcomeOf,
  RECORDED,
  runFor,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  timeoutsOf,
  total,
  victimOf,
  type Params,
} from "@/entities/pattern/catalog/deadlock/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/deadlock/verifiedRuns";

const RESULTS = resolve(process.cwd(), "../research/verify/deadlock/results.tsv");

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

const pairs = (cell: string | undefined) =>
  cell
    ? cell.split(",").map((pair) => {
        const [id, value] = pair.split(":").map(Number);
        return { id, value };
      })
    : [];

const run = (params: Params) => runFor(VERIFIED, params);
const finalTotal = (params: Params) => total(run(params).final?.state ?? []);

describe("deadlock model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per listed parameter set", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(RECORDED.length);
    for (const params of RECORDED) expect(() => run(params)).not.toThrow();
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = VERIFIED.runs.find(
        (item) => item.db === row.db && item.scenario === row.scenario,
      );
      if (!recorded) throw new Error(`missing ${row.run_id}`);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toEqual({ note: row.message, state: pairs(row.state) });
        continue;
      }
      const step = recorded.steps[Number(row.step) - 1];
      expect(step, `${row.run_id} step ${row.step}`).toMatchObject({
        session: row.session,
        action: row.action,
        result: row.result,
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: row.finished_at_step ? Number(row.finished_at_step) : null,
        elapsedMs: Number(row.elapsed_ms),
        state: pairs(row.state),
      });
    }
  });
});

describe("deadlock outcomes (pinned from the recorded runs)", () => {
  it("InnoDB rolls back the transaction that closed the cycle when both changed one row, at once", () => {
    const victim = victimOf(run({ db: "mysql", scenario: "opposite-order" }));
    expect(victim).toMatchObject({ session: "T2", step: 6, code: "1213", closer: "T2" });
    expect(victim?.elapsedMs).toBeLessThan(100);
    expect(run({ db: "mysql", scenario: "opposite-order" }).steps[5]).toMatchObject({
      sqlstate: "40001",
      message: "Deadlock found when trying to get lock; try restarting transaction",
    });
  });

  it("InnoDB rolls back the smaller transaction even when the larger one closed the cycle", () => {
    const recorded = run({ db: "mysql", scenario: "heavy-closer" });
    expect(recorded.steps[3]).toMatchObject({ session: "T2", affected: 4 });
    expect(victimOf(recorded)).toMatchObject({ session: "T1", step: 5, closer: "T2" });
    expect(recorded.final?.note).toContain("WE ROLL BACK TRANSACTION (1)");
  });

  it("PostgreSQL aborts the transaction whose deadlock check ran, after deadlock_timeout (1s)", () => {
    for (const scenario of ["opposite-order", "heavy-closer"] as const) {
      const recorded = run({ db: "postgresql", scenario });
      const victim = victimOf(recorded);
      expect(victim).toMatchObject({ session: "T2", step: 6, code: "40P01", closer: "T2" });
      expect(victim?.elapsedMs).toBeGreaterThanOrEqual(1000);
      expect(recorded.final?.note).toBe("deadlock_timeout=1s");
      expect(recorded.steps[5]?.message).toMatch(
        /^deadlock detected DETAIL: Process \d+ waits for ShareLock/,
      );
    }
  });

  it("after the error, PostgreSQL refuses statements until ROLLBACK and turns COMMIT into ROLLBACK", () => {
    const recorded = run({ db: "postgresql", scenario: "opposite-order" });
    expect(recorded.steps[7]).toMatchObject({ session: "T2", result: "error", sqlstate: "25P02" });
    expect(recorded.steps[9]).toMatchObject({
      session: "T2",
      action: "commit",
      message: "command=ROLLBACK",
    });
  });

  it("after 1213, InnoDB has already rolled back the victim's whole transaction", () => {
    const recorded = run({ db: "mysql", scenario: "opposite-order" });
    // T2 reads account 2 back at 100: its own earlier -10 was undone with the transaction.
    expect(recorded.steps[7]).toMatchObject({ session: "T2", result: "ok", rows: [100] });
  });

  it("the retried victim commits and every account ends where the two transfers should leave it", () => {
    for (const params of RECORDED.filter((p) => p.scenario !== "detect-off")) {
      const recorded = run(params);
      expect(finalTotal(params), JSON.stringify(params)).toBe(
        INITIAL_TOTAL - (params.scenario === "heavy-closer" ? 30 : 0),
      );
      expect(recorded.final?.state.slice(0, 2)).toEqual([
        { id: 1, value: 100 },
        { id: 2, value: 100 },
      ]);
      if (params.scenario !== "same-order") {
        expect(outcomeOf(recorded)).toBe("retried");
        expect(recorded.steps.at(-1)).toMatchObject({ action: "retry", result: "ok" });
      }
    }
  });

  it("locking in the same order makes T2 queue behind T1 with no error", () => {
    for (const db of ["mysql", "postgresql"] as const) {
      const recorded = run({ db, scenario: "same-order" });
      expect(outcomeOf(recorded)).toBe("queued");
      expect(recorded.steps[3]).toMatchObject({ session: "T2", finishedAtStep: 9 });
    }
  });

  it("with innodb_deadlock_detect OFF both UPDATEs give up with 1205 and COMMIT keeps half of each transfer", () => {
    const recorded = run({ db: "mysql", scenario: "detect-off" });
    expect(outcomeOf(recorded)).toBe("timeout");
    expect(timeoutsOf(recorded).map((step) => step.session)).toEqual(["T1", "T2"]);
    for (const step of timeoutsOf(recorded)) {
      expect(step.elapsedMs).toBeGreaterThanOrEqual(2000);
      expect(step.sqlstate).toBe("HY000");
    }
    expect(recorded.final?.state.slice(0, 2)).toEqual([
      { id: 1, value: 90 },
      { id: 2, value: 90 },
    ]);
    expect(finalTotal({ db: "mysql", scenario: "detect-off" })).toBe(INITIAL_TOTAL - 20);
  });
});

describe("deadlock replay", () => {
  it("shows the cycle, the victim and the retry on the card run", () => {
    const thumb = run(THUMBNAIL_KEY);
    expect(deadlockTickAt(thumb, 5)).toMatchObject({
      sessions: { T1: "waiting", T2: "active" },
      victim: null,
    });
    expect(deadlockTickAt(thumb, 6)).toMatchObject({
      sessions: { T1: "active", T2: "failed" },
      victim: { session: "T2" },
    });
    expect(deadlockTickAt(thumb, 9).total).toBe(500);
    expect(deadlockTickAt(thumb, 9).state.slice(0, 2)).toEqual([
      { id: 1, value: 90 },
      { id: 2, value: 110 },
    ]);
    expect(deadlockTickAt(thumb, 11).sessions).toEqual({ T1: "committed", T2: "committed" });
    expect(deadlockTickAt(thumb, 11).state.slice(0, 2)).toEqual([
      { id: 1, value: 100 },
      { id: 2, value: 100 },
    ]);
    expect(thumb.steps).toHaveLength(THUMBNAIL_SCENARIO.steps);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.periodMs - 1)).toBe(11);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stillAtMs)).toBe(6);
  });
});
