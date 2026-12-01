/*
 * Thumbnail scenario (THUMBNAIL_KEY below): PostgreSQL 17, READ COMMITTED, scenario "wait".
 * - Start: account 1 has balance 100. T1 runs SELECT ... FOR UPDATE and holds the row.
 * - Event: T2's SELECT ... FOR UPDATE on the same row waits; its timer runs for about 1.9 s
 *   until T1 writes 70 and commits.
 * - Notice: T2 then reads 70, not 100, and writes 40. Waiting is the price of reading fresh data.
 */

/**
 * Pessimistic locking simulation. Nothing here is simulated in the usual sense: every run is a
 * recorded run on a real PostgreSQL 17 or MySQL 8.4 server
 * (research/verify/pessimistic-locking/results.tsv, turned into verifiedRuns.ts). This module only
 * replays a run, either step by step or on the recorded clock (`issuedMs`, `waitedMs`).
 *
 * Parameters: `db`, `scenario` and `isolation` (the SQL level name). Scenarios:
 * - wait:             T2's FOR UPDATE on T1's row waits until T1 commits.
 * - nowait:           T2 adds NOWAIT and fails at once.
 * - lock-timeout:     T2 waits at most lock_timeout (PostgreSQL) / innodb_lock_wait_timeout (MySQL)
 *                     = 1 s, then runs one more SELECT in the same transaction.
 * - skip-locked:      two workers take the next queued job with FOR UPDATE SKIP LOCKED.
 * - queue-for-update: the same queue with plain FOR UPDATE.
 * - for-share:        both take FOR SHARE; T2's UPDATE then waits for T1.
 * - scope-no-index:   T1 locks alice's row through an unindexed column; T2 asks for bob's row NOWAIT.
 * - scope-index:      the same with an index on the column.
 *
 * T1 keeps its lock for HOLD_MS before it writes or commits (the work done inside the lock).
 */

export type Database = "postgresql" | "mysql";
export type Isolation = "READ COMMITTED" | "REPEATABLE READ";
export type Scenario =
  | "wait"
  | "nowait"
  | "lock-timeout"
  | "skip-locked"
  | "queue-for-update"
  | "for-share"
  | "scope-no-index"
  | "scope-index";
export type Session = "T1" | "T2";

export const DATABASES: readonly Database[] = ["postgresql", "mysql"];
export const SCENARIOS: readonly Scenario[] = [
  "wait",
  "nowait",
  "lock-timeout",
  "skip-locked",
  "queue-for-update",
  "for-share",
  "scope-no-index",
  "scope-index",
];
export const SESSIONS: readonly Session[] = ["T1", "T2"];

/** Each database's default level comes first. */
export const DEFAULT_ISOLATION: Readonly<Record<Database, Isolation>> = {
  postgresql: "READ COMMITTED",
  mysql: "REPEATABLE READ",
};

/** How long T1 holds the lock before it writes and commits, in every run (run.mjs). */
export const HOLD_MS = 1500;
/** lock_timeout / innodb_lock_wait_timeout in the lock-timeout scenario. */
export const LOCK_WAIT_LIMIT_MS = 1000;

export interface RecordedStep {
  readonly session: string;
  /** begin, set, lock, read, write, commit or rollback. */
  readonly action: string;
  readonly statement: string;
  /** ok, error or skipped (a write after a lock that was not acquired). */
  readonly result: string;
  /** Rows a lock or read returned, e.g. "id=1 balance=100"; "none" for no rows. */
  readonly rows: string;
  readonly sqlstate: string;
  /** MySQL error number; empty for PostgreSQL. */
  readonly errorCode: string;
  readonly message: string;
  /** When the statement was sent, from the start of the run (rounded to 10 ms). */
  readonly issuedMs: number;
  /** How long the statement took; for a statement that waited for a lock, the wait. */
  readonly waitedMs: number;
  /** Set when the statement finished during a later step (it waited for a lock until then). */
  readonly finishedAtStep: number | null;
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly scenario: string;
  readonly isolation: string;
  readonly steps: readonly RecordedStep[];
  /** The rows the final check read after both sessions ended. */
  readonly final: string;
}

export interface VerifiedData {
  readonly date: string;
  readonly versions: Readonly<Record<string, { readonly image: string; readonly version: string }>>;
  readonly runs: readonly RecordedRun[];
}

export interface RunKey {
  readonly db: Database;
  readonly scenario: Scenario;
  readonly isolation: Isolation;
}

export function findRun(data: VerifiedData, key: RunKey): RecordedRun {
  const run = data.runs.find(
    (item) =>
      item.db === key.db && item.scenario === key.scenario && item.isolation === key.isolation,
  );
  if (!run) throw new Error(`no recorded run for ${JSON.stringify(key)}`);
  return run;
}

/** Isolation levels recorded for a database and scenario, default first. */
export function isolationsFor(data: VerifiedData, db: Database, scenario: Scenario): Isolation[] {
  const found = data.runs
    .filter((run) => run.db === db && run.scenario === scenario)
    .map((run) => run.isolation as Isolation);
  return found.sort(
    (a, b) => Number(b === DEFAULT_ISOLATION[db]) - Number(a === DEFAULT_ISOLATION[db]),
  );
}

/**
 * What a failed statement takes with it. PostgreSQL aborts the whole transaction on any error
 * (later statements get 25P02 until ROLLBACK). InnoDB rolls back the whole transaction on a
 * deadlock (1213) but only the statement on a lock wait timeout (1205) or NOWAIT (3572).
 */
export function errorScope(db: Database, step: RecordedStep): "transaction" | "statement" | null {
  if (step.result !== "error") return null;
  if (db === "postgresql") return "transaction";
  return step.errorCode === "1213" ? "transaction" : "statement";
}

/** How a step looks after `cursor` steps have been issued. */
export type StepView =
  | { readonly kind: "pending" }
  | { readonly kind: "waiting" }
  | { readonly kind: "done"; readonly waitedMs: number }
  | { readonly kind: "failed"; readonly waitedMs: number }
  | { readonly kind: "skipped" };

export function stepView(step: RecordedStep, index: number, cursor: number): StepView {
  const issuedAt = index + 1;
  if (issuedAt > cursor) return { kind: "pending" };
  if ((step.finishedAtStep ?? issuedAt) > cursor) return { kind: "waiting" };
  if (step.result === "skipped") return { kind: "skipped" };
  if (step.result === "error") return { kind: "failed", waitedMs: step.waitedMs };
  return { kind: "done", waitedMs: step.waitedMs };
}

/** How a step looks at `timeMs` on the recorded clock, with the time waited so far. */
export type TimedStepView =
  | { readonly kind: "pending" }
  | { readonly kind: "waiting"; readonly elapsedMs: number }
  | { readonly kind: "done"; readonly waitedMs: number }
  | { readonly kind: "failed"; readonly waitedMs: number }
  | { readonly kind: "skipped" };

export function stepViewAt(step: RecordedStep, timeMs: number): TimedStepView {
  if (timeMs < step.issuedMs) return { kind: "pending" };
  if (timeMs < step.issuedMs + step.waitedMs)
    return { kind: "waiting", elapsedMs: timeMs - step.issuedMs };
  if (step.result === "skipped") return { kind: "skipped" };
  if (step.result === "error") return { kind: "failed", waitedMs: step.waitedMs };
  return { kind: "done", waitedMs: step.waitedMs };
}

/** When the last statement finished, on the recorded clock. */
export function durationMs(run: RecordedRun): number {
  return Math.max(...run.steps.map((step) => step.issuedMs + step.waitedMs));
}

export type SessionState = "idle" | "active" | "waiting" | "failed" | "committed" | "rolled-back";

function sessionStateFrom(
  run: RecordedRun,
  session: Session,
  view: (step: RecordedStep, index: number) => StepView | TimedStepView,
): SessionState {
  let state: SessionState = "idle";
  run.steps.forEach((step, index) => {
    if (step.session !== session) return;
    const seen = view(step, index);
    if (seen.kind === "pending") return;
    if (seen.kind === "waiting") {
      state = "waiting";
      return;
    }
    if (state === "waiting") state = "active";
    if (seen.kind === "failed") {
      // A statement-level error leaves the transaction open (InnoDB 1205 and 3572).
      state = errorScope(run.db as Database, step) === "transaction" ? "failed" : "active";
      return;
    }
    if (seen.kind === "skipped") return;
    if (step.action === "commit") state = state === "failed" ? "rolled-back" : "committed";
    else if (step.action === "rollback") state = "rolled-back";
    else if (state !== "failed") state = "active";
  });
  return state;
}

/** Where each transaction stands after `cursor` steps. */
export function sessionState(run: RecordedRun, session: Session, cursor: number): SessionState {
  return sessionStateFrom(run, session, (step, index) => stepView(step, index, cursor));
}

/** Where each transaction stands at `timeMs` on the recorded clock. */
export function sessionStateAt(run: RecordedRun, session: Session, timeMs: number): SessionState {
  return sessionStateFrom(run, session, (step) => stepViewAt(step, timeMs));
}

/**
 * What T2's lock request (its first lock step) ran into:
 * - granted:            it got its rows at once
 * - waited:             it waited for T1, then got its rows
 * - skipped-to-next:    SKIP LOCKED passed T1's row and returned another one
 * - nowait-error:       NOWAIT failed at once
 * - timeout:            it gave up after the lock wait limit
 * - deadlock:           the database broke a deadlock by rolling T2 back
 * - serialization-failure: it waited, then PostgreSQL REPEATABLE READ refused the changed row
 */
export type Outcome =
  | "granted"
  | "waited"
  | "skipped-to-next"
  | "nowait-error"
  | "timeout"
  | "deadlock"
  | "serialization-failure";

/** The first lock step of T2: the request the scenario is about. */
export function contendedStep(run: RecordedRun): RecordedStep & { readonly step: number } {
  const index = run.steps.findIndex((step) => step.session === "T2" && step.action === "lock");
  const step = run.steps[index];
  if (!step) throw new Error(`run ${run.db}/${run.scenario} has no T2 lock step`);
  return { ...step, step: index + 1 };
}

/** A statement that took this long was waiting for a lock (the rest finish in a few ms). */
const WAIT_THRESHOLD_MS = 200;

export function outcomeOf(run: RecordedRun): Outcome {
  const step = contendedStep(run);
  if (step.result === "error") {
    if (step.sqlstate === "40001" && step.errorCode === "") return "serialization-failure";
    if (step.errorCode === "1213") return "deadlock";
    if (step.statement.includes("NOWAIT")) return "nowait-error";
    return "timeout";
  }
  if (step.statement.includes("SKIP LOCKED")) return "skipped-to-next";
  return step.waitedMs >= WAIT_THRESHOLD_MS ? "waited" : "granted";
}

/** The longest any statement in the run waited (T2's lock, or T2's UPDATE under FOR SHARE). */
export function longestWaitMs(run: RecordedRun): number {
  return Math.max(
    ...run.steps.map((step) => (step.waitedMs >= WAIT_THRESHOLD_MS ? step.waitedMs : 0)),
  );
}

/** The card loop: PostgreSQL READ COMMITTED, T2 waits for T1's FOR UPDATE, then reads 70. */
export const THUMBNAIL_KEY: RunKey = {
  db: "postgresql",
  scenario: "wait",
  isolation: "READ COMMITTED",
};

export const THUMBNAIL_SCENARIO = {
  /** The loop plays the recorded clock at this speed, then holds the end. */
  speed: 1,
  holdMs: 2500,
  /** Recorded duration of the thumbnail run (checked against verifiedRuns.ts in the tests). */
  runMs: 2170,
  get periodMs() {
    return this.runMs / this.speed + this.holdMs;
  },
  /** Reduced motion: the end, with both committed and the balance at 40. */
  get stillAtMs() {
    return this.runMs / this.speed + 100;
  },
};

/** Recorded-clock time at `loopMs` in the thumbnail loop. */
export function thumbnailClock(loopMs: number): number {
  return Math.min(THUMBNAIL_SCENARIO.runMs, loopMs * THUMBNAIL_SCENARIO.speed);
}
