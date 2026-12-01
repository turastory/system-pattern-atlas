/*
 * Thumbnail scenario (THUMBNAIL_KEY below): MySQL 8.4 InnoDB, "opposite-order".
 * - Start: accounts 1 and 2 hold 100 each. T1 locks row 1 (UPDATE), T2 locks row 2.
 * - Event: T1 asks for row 2 and waits; T2 asks for row 1 and closes the cycle.
 * - Notice: InnoDB rolls T2 back at once with ERROR 1213 (40001), T1's UPDATE goes through and
 *   commits, then T2 runs its whole transfer again and the balances end at 100 and 100.
 */

/**
 * Deadlock simulation. Every run is a recorded run on a real MySQL 8.4 or PostgreSQL 17 server
 * (research/verify/deadlock/results.tsv, turned into verifiedRuns.ts); this module replays it.
 *
 * Table: accounts (id PRIMARY KEY, balance), ids 1 to 5 at 100. T1 moves 10 from account 1 to
 * account 2, T2 moves 10 from account 2 to account 1, each as two UPDATEs. Steps: both begin,
 * T1 updates its first row, T2 its first row, T1 its second row, T2 its second row, each reads
 * its first row back, T1 commits, T2 commits, then the deadlock victim runs its transfer again.
 *
 * Parameters: `db` and `scenario`; on MySQL also `innodb_deadlock_detect`:
 * - opposite-order: T1 takes 1 then 2, T2 takes 2 then 1.
 * - heavy-closer:   the same, but T2's first UPDATE also changes rows 3 to 5.
 * - same-order:     both take row 1 first, then row 2.
 * - detect-off:     opposite-order with innodb_deadlock_detect = OFF and
 *                   innodb_lock_wait_timeout = 2 (MySQL only).
 * MySQL runs at REPEATABLE READ and PostgreSQL at READ COMMITTED, each server's default.
 */

import {
  findRun,
  isDeadlockError,
  tickAt,
  type RecordedRun,
  type RecordedStep,
  type TableRow,
  type Tick,
  type VerifiedData,
} from "@/entities/pattern/catalog/gap-lock/replay";

export type Database = "mysql" | "postgresql";
export type Scenario = "opposite-order" | "heavy-closer" | "same-order" | "detect-off";

export interface Params {
  readonly db: Database;
  readonly scenario: Scenario;
}

export const RECORDED: readonly Params[] = [
  { db: "mysql", scenario: "opposite-order" },
  { db: "mysql", scenario: "heavy-closer" },
  { db: "mysql", scenario: "same-order" },
  { db: "mysql", scenario: "detect-off" },
  { db: "postgresql", scenario: "opposite-order" },
  { db: "postgresql", scenario: "heavy-closer" },
  { db: "postgresql", scenario: "same-order" },
];

/** Server settings each run used (innodb_deadlock_detect is OFF only in detect-off). */
export function settingsOf(params: Params): Readonly<Record<string, string>> {
  if (params.db === "postgresql") return { deadlock_timeout: "1s" };
  return params.scenario === "detect-off"
    ? { innodb_deadlock_detect: "OFF", innodb_lock_wait_timeout: "2" }
    : { innodb_deadlock_detect: "ON", innodb_lock_wait_timeout: "50" };
}

export const INITIAL_ROWS: readonly TableRow[] = [1, 2, 3, 4, 5].map((id) => ({ id, value: 100 }));
export const INITIAL_TOTAL = 500;

export function runFor(data: VerifiedData, params: Params): RecordedRun {
  const isolation = params.db === "mysql" ? "REPEATABLE READ" : "READ COMMITTED";
  return findRun(data, { db: params.db, isolation, scenario: params.scenario });
}

/** The deadlock as recorded: who got the error, and how long its statement had waited. */
export interface Victim {
  readonly session: string;
  /** 1-based step of the statement that got the error. */
  readonly step: number;
  /** "1213" (MySQL ER_LOCK_DEADLOCK, SQLSTATE 40001) or "40P01" (PostgreSQL). */
  readonly code: string;
  readonly elapsedMs: number;
  /** The session whose request closed the cycle (the last of the four UPDATEs). */
  readonly closer: string;
}

export function victimOf(run: RecordedRun): Victim | null {
  const index = run.steps.findIndex(isDeadlockError);
  const step = run.steps[index];
  if (!step) return null;
  return {
    session: step.session,
    step: index + 1,
    code: step.errorCode || step.sqlstate,
    elapsedMs: step.elapsedMs,
    closer: run.steps.filter((item) => item.action === "update").at(-1)?.session ?? "",
  };
}

/** Lock wait timeouts (MySQL ER_LOCK_WAIT_TIMEOUT 1205): only the statement was rolled back. */
export function timeoutsOf(run: RecordedRun): RecordedStep[] {
  return run.steps.filter((step) => step.errorCode === "1205");
}

export function total(rows: readonly TableRow[]): number {
  return rows.reduce((sum, row) => sum + row.value, 0);
}

/** One tick plus the victim once its error has come back. */
export interface DeadlockTick extends Tick {
  readonly victim: Victim | null;
  readonly total: number;
}

export function deadlockTickAt(run: RecordedRun, cursor: number): DeadlockTick {
  const tick = tickAt(run, cursor, INITIAL_ROWS);
  const victim = victimOf(run);
  const seen =
    victim !== null && (run.steps[victim.step - 1]?.finishedAtStep ?? victim.step) <= tick.cursor;
  return { ...tick, victim: seen ? victim : null, total: total(tick.state) };
}

/**
 * What the run shows once every step has run:
 * - retried:  a deadlock victim was rolled back and its rerun committed
 * - timeout:  no deadlock error; statements gave up with 1205 and the transactions went on
 * - queued:   one transaction waited for the other and no error happened
 */
export type Outcome = "retried" | "timeout" | "queued";

export function outcomeOf(run: RecordedRun): Outcome {
  if (victimOf(run)) return "retried";
  if (timeoutsOf(run).length > 0) return "timeout";
  return "queued";
}

export const THUMBNAIL_KEY: Params = { db: "mysql", scenario: "opposite-order" };

export const THUMBNAIL_SCENARIO = {
  /** One step every 800 ms (11 steps with the retry), then the result stays for 2.8 s. */
  stepMs: 800,
  holdMs: 2800,
  steps: 11,
  get periodMs() {
    return this.stepMs * this.steps + this.holdMs;
  },
  /** Reduced motion: step 6, right after InnoDB rolled T2 back. */
  get stillAtMs() {
    return this.stepMs * 6 + 100;
  },
};

export function thumbnailCursor(timeMs: number): number {
  return Math.min(THUMBNAIL_SCENARIO.steps, Math.floor(timeMs / THUMBNAIL_SCENARIO.stepMs));
}
