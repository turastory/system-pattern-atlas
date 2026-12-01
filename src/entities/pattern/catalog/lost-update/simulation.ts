/*
 * Thumbnail scenario (THUMBNAIL_KEY below): MySQL 8.4 InnoDB, REPEATABLE READ (its default),
 * plain SELECT then UPDATE ... SET value = <read + 1>.
 * - Start: the counter is 0; T1 and T2 both read 0.
 * - Event: T1 writes 1; T2's UPDATE waits for T1's row lock, T1 commits, T2 writes 1 and commits.
 * - Notice: both transactions committed an increment, but the counter ends at 1, not 2.
 */

/**
 * Lost update simulation. Nothing here is simulated in the usual sense: every run is a recorded
 * run on a real PostgreSQL 17 or MySQL 8.4 server (research/verify/lost-update/results.tsv,
 * turned into verifiedRuns.ts). This module only replays a run step by step.
 *
 * The interleaving is the same for every run: T1 and T2 begin, both read the counter, both
 * write, T1 commits, T2 commits. Parameters: `db`, `isolation` (the SQL level name) and `fix`
 * (how the increment is written):
 * - plain:      SELECT value, then UPDATE counters SET value = <value read + 1>
 * - atomic:     the same plain SELECT, then UPDATE counters SET value = value + 1 (the read
 *               value is not used; under InnoDB SERIALIZABLE that SELECT still takes a shared lock)
 * - for-update: SELECT ... FOR UPDATE, then SET value = <value read + 1>
 * - version:    SET value = <read + 1>, version = <read + 1> WHERE version = <version read>
 */

export type Database = "postgresql" | "mysql";
export type Isolation = "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";
export type Fix = "plain" | "atomic" | "for-update" | "version";
export type Session = "T1" | "T2";

export const DATABASES: readonly Database[] = ["postgresql", "mysql"];
export const ISOLATIONS: readonly Isolation[] = [
  "READ COMMITTED",
  "REPEATABLE READ",
  "SERIALIZABLE",
];
export const FIXES: readonly Fix[] = ["plain", "atomic", "for-update", "version"];
export const SESSIONS: readonly Session[] = ["T1", "T2"];

/** Counter value before step 1 in every run. */
export const INITIAL_COUNTER = 0;

export interface RecordedStep {
  readonly session: string;
  /** begin, read, write or commit. */
  readonly action: string;
  /** The statement as sent; a skipped write shows its template, e.g. `<value + 1>`. */
  readonly statement: string;
  /** ok, ok-after-wait, error, error-after-wait or skipped. */
  readonly result: string;
  /** Counter value the read returned. */
  readonly value: number | null;
  /** Rows the write changed (0 = the version check did not match). */
  readonly affected: number | null;
  readonly sqlstate: string;
  /** MySQL error number; empty for PostgreSQL. */
  readonly errorCode: string;
  readonly message: string;
  /** Set when the statement finished during a later step (it waited for a lock until then). */
  readonly finishedAtStep: number | null;
  /** Committed counter value a new reader saw at the end of this step. */
  readonly committed: number;
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly isolation: string;
  readonly fix: string;
  readonly steps: readonly RecordedStep[];
  readonly final: {
    /** held: the counter equals the increments that committed; lost: it is smaller. */
    readonly invariant: string;
    readonly counter: number;
    /** Writes that changed the row and whose transaction committed. */
    readonly increments: number;
  } | null;
}

export interface VerifiedData {
  readonly date: string;
  readonly versions: Readonly<Record<string, { readonly image: string; readonly version: string }>>;
  readonly runs: readonly RecordedRun[];
}

export interface RunKey {
  readonly db: Database;
  readonly isolation: Isolation;
  readonly fix: Fix;
}

export function findRun(data: VerifiedData, key: RunKey): RecordedRun {
  const run = data.runs.find(
    (item) => item.db === key.db && item.isolation === key.isolation && item.fix === key.fix,
  );
  if (!run) throw new Error(`no recorded run for ${JSON.stringify(key)}`);
  return run;
}

export const STEP_COUNT = 8;

/** How a step looks after `cursor` steps have been issued. */
export type StepView =
  | { readonly kind: "pending" }
  | { readonly kind: "waiting" }
  | { readonly kind: "done"; readonly waited: boolean; readonly finishedAtStep: number }
  | { readonly kind: "failed"; readonly waited: boolean; readonly finishedAtStep: number }
  | { readonly kind: "skipped" };

export function stepView(step: RecordedStep, index: number, cursor: number): StepView {
  const issuedAt = index + 1;
  if (issuedAt > cursor) return { kind: "pending" };
  const finishedAtStep = step.finishedAtStep ?? issuedAt;
  if (finishedAtStep > cursor) return { kind: "waiting" };
  if (step.result === "skipped") return { kind: "skipped" };
  const waited = finishedAtStep !== issuedAt;
  if (step.result.startsWith("error")) return { kind: "failed", waited, finishedAtStep };
  return { kind: "done", waited, finishedAtStep };
}

export type SessionState = "idle" | "active" | "waiting" | "committed" | "aborted";

export interface SessionView {
  readonly state: SessionState;
  /** Counter value this transaction read, once its read has returned. */
  readonly read: number | null;
  /** Value this transaction's write set (null until the write has run, or if it changed nothing). */
  readonly wrote: number | null;
}

function sessionView(run: RecordedRun, session: Session, cursor: number): SessionView {
  let state: SessionState = "idle";
  let read: number | null = null;
  let wrote: number | null = null;
  run.steps.forEach((step, index) => {
    if (step.session !== session || state === "aborted") return;
    const view = stepView(step, index, cursor);
    if (view.kind === "pending") return;
    if (view.kind === "waiting") {
      state = "waiting";
      return;
    }
    if (view.kind === "failed") {
      state = "aborted";
      return;
    }
    if (state === "waiting" || view.kind === "skipped") return;
    if (step.action === "read") read = step.value;
    if (step.action === "write" && step.affected === 1) wrote = writtenValue(run, step);
    state = step.action === "commit" ? "committed" : "active";
  });
  return { state, read, wrote };
}

/**
 * The value a write set. For plain, for-update and version the statement carries it
 * (`SET value = 2`). For atomic it is one more than the committed value at the step the write
 * finished: a row lock makes a second writer wait until the first one commits (or rolls back),
 * so the row it adds to is always committed by then.
 */
function writtenValue(run: RecordedRun, step: RecordedStep): number {
  const literal = /SET value = (\d+)/.exec(step.statement);
  if (literal) return Number(literal[1]);
  return committedAt(run, step.finishedAtStep ?? run.steps.indexOf(step) + 1) + 1;
}

/** Counter value a new reader sees after `cursor` steps. */
export function committedAt(run: RecordedRun, cursor: number): number {
  if (cursor <= 0) return INITIAL_COUNTER;
  return run.steps[Math.min(cursor, run.steps.length) - 1]?.committed ?? INITIAL_COUNTER;
}

/** Everything a stage needs to draw the run after `cursor` steps (0..STEP_COUNT). */
export interface Tick {
  readonly cursor: number;
  /** The step issued last, 1-based; 0 before the first. */
  readonly step: number;
  readonly steps: readonly StepView[];
  readonly sessions: Readonly<Record<Session, SessionView>>;
  readonly committed: number;
  /** Set once every step has run. */
  readonly outcome: Outcome | null;
}

export function tickAt(run: RecordedRun, cursor: number): Tick {
  const clamped = Math.max(0, Math.min(STEP_COUNT, cursor));
  return {
    cursor: clamped,
    step: clamped,
    steps: run.steps.map((step, index) => stepView(step, index, clamped)),
    sessions: {
      T1: sessionView(run, "T1", clamped),
      T2: sessionView(run, "T2", clamped),
    },
    committed: committedAt(run, clamped),
    outcome: clamped === STEP_COUNT ? outcomeOf(run) : null,
  };
}

/**
 * What the run shows once every step has run:
 * - lost: both increments committed, the counter shows only one
 * - both: both increments landed (the second one waited and built on the first)
 * - aborted: the database rolled one transaction back with an error; the application retries
 * - conflict: the version check matched no row; the application rereads and retries
 */
export type Outcome = "lost" | "both" | "aborted" | "conflict";

export function outcomeOf(run: RecordedRun): Outcome {
  if (run.final?.invariant === "lost") return "lost";
  if (run.steps.some((step) => step.result.startsWith("error"))) return "aborted";
  if (run.steps.some((step) => step.action === "write" && step.affected === 0)) return "conflict";
  return "both";
}

/** The error that stopped a transaction, if any. */
export function firstError(run: RecordedRun): (RecordedStep & { readonly step: number }) | null {
  const index = run.steps.findIndex((step) => step.result.startsWith("error"));
  const step = run.steps[index];
  return step ? { ...step, step: index + 1 } : null;
}

/** The card loop: MySQL InnoDB REPEATABLE READ, plain read-then-write. Both commit, counter 1. */
export const THUMBNAIL_KEY: RunKey = {
  db: "mysql",
  isolation: "REPEATABLE READ",
  fix: "plain",
};

export const THUMBNAIL_SCENARIO = {
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  get periodMs() {
    return this.stepMs * STEP_COUNT + this.holdMs;
  },
  /** Reduced motion: the end, with both committed and the counter at 1. */
  get stillAtMs() {
    return this.stepMs * STEP_COUNT + 100;
  },
};

/** Steps issued at `timeMs` in the thumbnail loop (0..STEP_COUNT). */
export function thumbnailCursor(timeMs: number): number {
  return Math.min(STEP_COUNT, Math.floor(timeMs / THUMBNAIL_SCENARIO.stepMs));
}
