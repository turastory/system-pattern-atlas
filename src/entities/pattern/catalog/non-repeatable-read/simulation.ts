/*
 * Thumbnail scenario (THUMBNAIL_KEY below): PostgreSQL 17, READ COMMITTED (its default),
 * T2 changes the price.
 * - Start: product 1 costs 100; T1 reads 100.
 * - Event: T2 sets the price to 120 and commits.
 * - Notice: T1 reads the same row again in the same transaction and gets 120.
 */

/**
 * Non-repeatable read simulation. Every run is a recorded run on a real PostgreSQL 17 or
 * MySQL 8.4 server (research/verify/non-repeatable-read/results.tsv, turned into
 * verifiedRuns.ts). This module only replays a run step by step.
 *
 * The interleaving is the same for every run: T1 and T2 begin, T1 reads the price of product
 * 1, T2 writes that row, T2 commits, T1 reads the price again, T1 commits. Parameters: `db`,
 * `isolation` (the SQL level name) and `mode` (T1's first read, T2's write, T1's second read):
 * - update:                SELECT, UPDATE price = 120, SELECT
 * - delete:                SELECT, DELETE, SELECT
 * - for-share:             SELECT ... FOR SHARE, UPDATE price = 120, SELECT
 * - plain-then-for-update: SELECT, UPDATE price = 120, SELECT ... FOR UPDATE
 */

export type Database = "postgresql" | "mysql";
export type Isolation = "READ UNCOMMITTED" | "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";
export type Mode = "update" | "delete" | "for-share" | "plain-then-for-update";
export type Session = "T1" | "T2";

export const DATABASES: readonly Database[] = ["postgresql", "mysql"];
export const ISOLATIONS: readonly Isolation[] = [
  "READ UNCOMMITTED",
  "READ COMMITTED",
  "REPEATABLE READ",
  "SERIALIZABLE",
];
export const MODES: readonly Mode[] = ["update", "delete", "for-share", "plain-then-for-update"];

/** The price before step 1 in every run. A read of a deleted row returns `none`. */
export const INITIAL_PRICE = "100";
export const NO_ROW = "none";

export interface RecordedStep {
  readonly session: string;
  /** begin, read, write or commit. */
  readonly action: string;
  readonly statement: string;
  /** ok, ok-after-wait, error, error-after-wait or skipped. */
  readonly result: string;
  /** The price a read returned (`none` when the row was gone); empty for other steps. */
  readonly value: string;
  /** Rows T2's UPDATE or DELETE changed. */
  readonly affected: number | null;
  readonly sqlstate: string;
  readonly errorCode: string;
  readonly message: string;
  /** Set when the statement finished during a later step (it waited for a lock until then). */
  readonly finishedAtStep: number | null;
  /** The committed price a new reader saw at the end of this step. */
  readonly committed: string;
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly isolation: string;
  readonly mode: string;
  readonly steps: readonly RecordedStep[];
  readonly final: {
    /** non-repeatable, repeatable or aborted, as the recorder judged T1's two reads. */
    readonly result: string;
    /** The committed price after both transactions ended. */
    readonly value: string;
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
  readonly mode: Mode;
}

export function findRun(data: VerifiedData, key: RunKey): RecordedRun {
  const run = data.runs.find(
    (item) => item.db === key.db && item.isolation === key.isolation && item.mode === key.mode,
  );
  if (!run) throw new Error(`no recorded run for ${JSON.stringify(key)}`);
  return run;
}

export const STEP_COUNT = 7;

export type StepView =
  | { readonly kind: "pending" }
  | { readonly kind: "waiting" }
  | { readonly kind: "done"; readonly waited: boolean; readonly finishedAtStep: number }
  | { readonly kind: "failed"; readonly waited: boolean; readonly finishedAtStep: number }
  | { readonly kind: "skipped" };

/** How a step looks after `cursor` steps have been issued. */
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

function sessionState(run: RecordedRun, session: Session, cursor: number): SessionState {
  let state: SessionState = "idle";
  run.steps.forEach((step, index) => {
    if (step.session !== session || state === "aborted" || state === "waiting") return;
    const view = stepView(step, index, cursor);
    if (view.kind === "pending" || view.kind === "skipped") return;
    if (view.kind === "waiting") state = "waiting";
    else if (view.kind === "failed") state = "aborted";
    else state = step.action === "commit" ? "committed" : "active";
  });
  return state;
}

/** The committed price a new reader sees after `cursor` steps. */
export function committedAt(run: RecordedRun, cursor: number): string {
  if (cursor <= 0) return INITIAL_PRICE;
  return run.steps[Math.min(cursor, run.steps.length) - 1]?.committed ?? INITIAL_PRICE;
}

/** Whether a read locks what it reads (`FOR SHARE` or `FOR UPDATE`), and how. */
export function lockingClause(step: RecordedStep): "FOR SHARE" | "FOR UPDATE" | null {
  if (step.action !== "read") return null;
  if (step.statement.endsWith("FOR SHARE")) return "FOR SHARE";
  if (step.statement.endsWith("FOR UPDATE")) return "FOR UPDATE";
  return null;
}

/** One of T1's reads once it has returned or failed. */
export interface T1Read {
  /** 1-based step number. */
  readonly step: number;
  /** The price it returned, `none` for a missing row, null when it failed. */
  readonly value: string | null;
  /** It returned a different value from T1's first read. */
  readonly changed: boolean;
  /** SQLSTATE or MySQL error number when it failed. */
  readonly error: string | null;
}

function t1Reads(run: RecordedRun, cursor: number): T1Read[] {
  const reads: T1Read[] = [];
  run.steps.forEach((step, index) => {
    if (step.session !== "T1" || step.action !== "read") return;
    const view = stepView(step, index, cursor);
    if (view.kind === "failed") {
      reads.push({
        step: index + 1,
        value: null,
        changed: false,
        error: step.errorCode || step.sqlstate,
      });
      return;
    }
    if (view.kind !== "done") return;
    const first = reads[0]?.value;
    reads.push({
      step: index + 1,
      value: step.value,
      changed: first !== undefined && first !== null && first !== step.value,
      error: null,
    });
  });
  return reads;
}

/** Everything a stage needs to draw the run after `cursor` steps (0..STEP_COUNT). */
export interface Tick {
  readonly cursor: number;
  readonly steps: readonly StepView[];
  readonly sessions: Readonly<Record<Session, SessionState>>;
  /** T1's reads that have returned or failed, in order. */
  readonly reads: readonly T1Read[];
  readonly committed: string;
  /** T2's written price (or `none` for the DELETE) while T2 is still open, null otherwise. */
  readonly uncommitted: string | null;
  /** Set once every step has run. */
  readonly outcome: Outcome | null;
}

/** What T2's write leaves: the new price, or `none` for the DELETE. */
export function writtenValue(run: RecordedRun): string {
  const write = run.steps.find((step) => step.action === "write");
  return write?.statement.startsWith("DELETE") ? NO_ROW : "120";
}

export function tickAt(run: RecordedRun, cursor: number): Tick {
  const clamped = Math.max(0, Math.min(STEP_COUNT, cursor));
  const sessions = { T1: sessionState(run, "T1", clamped), T2: sessionState(run, "T2", clamped) };
  const writeIndex = run.steps.findIndex((step) => step.action === "write");
  const write = run.steps[writeIndex];
  const wrote = write ? stepView(write, writeIndex, clamped).kind === "done" : false;
  return {
    cursor: clamped,
    steps: run.steps.map((step, index) => stepView(step, index, clamped)),
    sessions,
    reads: t1Reads(run, clamped),
    committed: committedAt(run, clamped),
    uncommitted: wrote && sessions.T2 === "active" ? writtenValue(run) : null,
    outcome: clamped === STEP_COUNT ? outcomeOf(run) : null,
  };
}

/**
 * What the run shows once every step has run:
 * - non-repeatable: T1's second read returned a different value (or no row)
 * - aborted: T1's second read failed with an error instead of returning the new value
 * - blocked: T2's write waited for T1's shared lock until T1 committed
 * - snapshot: T2's write went through at once, but T1 read the same value twice
 */
export type Outcome = "non-repeatable" | "aborted" | "blocked" | "snapshot";

export function outcomeOf(run: RecordedRun): Outcome {
  const reads = t1Reads(run, STEP_COUNT);
  if (reads.some((read) => read.changed)) return "non-repeatable";
  if (reads.some((read) => read.error !== null)) return "aborted";
  const write = run.steps.find((step) => step.action === "write");
  if (write?.finishedAtStep != null) return "blocked";
  return "snapshot";
}

/** The card loop: PostgreSQL READ COMMITTED, T2 changes the price. */
export const THUMBNAIL_KEY: RunKey = {
  db: "postgresql",
  isolation: "READ COMMITTED",
  mode: "update",
};

export const THUMBNAIL_SCENARIO = {
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  get periodMs() {
    return this.stepMs * STEP_COUNT + this.holdMs;
  },
  /** Reduced motion: the end, with T1's reads 100 and 120. */
  get stillAtMs() {
    return this.stepMs * STEP_COUNT + 100;
  },
};

/** Steps issued at `timeMs` in the thumbnail loop (0..STEP_COUNT). */
export function thumbnailCursor(timeMs: number): number {
  return Math.min(STEP_COUNT, Math.floor(timeMs / THUMBNAIL_SCENARIO.stepMs));
}
