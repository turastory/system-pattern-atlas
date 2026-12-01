/**
 * Replays a recorded run of interleaved transactions step by step. The runs come from real
 * PostgreSQL 17 and MySQL 8.4 servers (research/verify/gap-lock and research/verify/deadlock,
 * turned into each entry's verifiedRuns.ts). Shared by the gap-lock and deadlock simulations.
 *
 * Step `n` (1-based) is issued at cursor `n`. A statement that was still running when the next
 * step was issued is shown as waiting until the step during which it finished.
 */

/** One InnoDB record lock from performance_schema.data_locks. */
export interface LockRow {
  readonly session: string;
  /** PRIMARY or the secondary index name. */
  readonly index: string;
  /** LOCK_MODE as InnoDB reports it: X, X,GAP, X,REC_NOT_GAP, X,GAP,INSERT_INTENTION, ... */
  readonly mode: string;
  readonly status: "GRANTED" | "WAITING" | string;
  /** LOCK_DATA: the index key and the primary key, e.g. "30, 3", or "supremum pseudo-record". */
  readonly data: string;
}

/** A row of the table as the admin connection saw it: id and room (gap-lock) or balance (deadlock). */
export interface TableRow {
  readonly id: number;
  readonly value: number;
}

export interface RecordedStep {
  readonly session: string;
  /** begin, read, insert, update, commit or retry. */
  readonly action: string;
  readonly statement: string;
  /** ok, ok-after-wait, error or error-after-wait. */
  readonly result: string;
  /** First column of each row a read returned. */
  readonly rows: readonly number[] | null;
  /** Rows an INSERT or UPDATE changed. */
  readonly affected: number | null;
  readonly sqlstate: string;
  /** MySQL error number (empty on PostgreSQL). */
  readonly errorCode: string;
  readonly message: string;
  /** Set when the statement finished during a later step (it waited for a lock until then). */
  readonly finishedAtStep: number | null;
  /** Time from the statement starting to its result. */
  readonly elapsedMs: number;
  /** InnoDB record locks after this step; null on PostgreSQL. */
  readonly locks: readonly LockRow[] | null;
  /** Committed table rows after this step. */
  readonly state: readonly TableRow[];
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly isolation: string;
  readonly scenario: string;
  readonly steps: readonly RecordedStep[];
  readonly final: { readonly note: string; readonly state: readonly TableRow[] } | null;
}

export interface VerifiedData {
  readonly date: string;
  readonly versions: Readonly<Record<string, { readonly image: string; readonly version: string }>>;
  readonly runs: readonly RecordedRun[];
}

export interface RunKey {
  readonly db: string;
  readonly isolation: string;
  readonly scenario: string;
}

export function findRun(data: VerifiedData, key: RunKey): RecordedRun {
  const run = data.runs.find(
    (item) =>
      item.db === key.db && item.isolation === key.isolation && item.scenario === key.scenario,
  );
  if (!run) throw new Error(`no recorded run for ${JSON.stringify(key)}`);
  return run;
}

export type StepView =
  | { readonly kind: "pending" }
  | { readonly kind: "waiting" }
  | { readonly kind: "done"; readonly waited: boolean; readonly finishedAtStep: number }
  | { readonly kind: "failed"; readonly waited: boolean; readonly finishedAtStep: number };

/** How a step looks after `cursor` steps have been issued. */
export function stepView(step: RecordedStep, index: number, cursor: number): StepView {
  const issuedAt = index + 1;
  if (issuedAt > cursor) return { kind: "pending" };
  const finishedAtStep = step.finishedAtStep ?? issuedAt;
  if (finishedAtStep > cursor) return { kind: "waiting" };
  const waited = finishedAtStep !== issuedAt;
  if (step.result.startsWith("error")) return { kind: "failed", waited, finishedAtStep };
  return { kind: "done", waited, finishedAtStep };
}

/**
 * idle before its first step; waiting while a statement waits; failed right after an error;
 * committed after COMMIT or a successful retry; active otherwise.
 */
export type SessionState = "idle" | "active" | "waiting" | "failed" | "committed";

export function sessionState(run: RecordedRun, session: string, cursor: number): SessionState {
  let state: SessionState = "idle";
  run.steps.forEach((step, index) => {
    if (step.session !== session || state === "waiting") return;
    const view = stepView(step, index, cursor);
    if (view.kind === "pending") return;
    if (view.kind === "waiting") state = "waiting";
    else if (view.kind === "failed") state = "failed";
    else state = step.action === "commit" || step.action === "retry" ? "committed" : "active";
  });
  return state;
}

export function sessionsOf(run: RecordedRun): string[] {
  return [...new Set(run.steps.map((step) => step.session))].sort();
}

/** Everything a stage needs to draw the run after `cursor` steps (0..steps.length). */
export interface Tick {
  readonly cursor: number;
  readonly steps: readonly StepView[];
  readonly sessions: Readonly<Record<string, SessionState>>;
  /** InnoDB record locks after the latest issued step (empty before step 1, null on PostgreSQL). */
  readonly locks: readonly LockRow[] | null;
  /** Committed table rows after the latest issued step. */
  readonly state: readonly TableRow[];
}

export function tickAt(run: RecordedRun, cursor: number, initial: readonly TableRow[]): Tick {
  const clamped = Math.max(0, Math.min(run.steps.length, cursor));
  const latest = clamped > 0 ? run.steps[clamped - 1] : undefined;
  return {
    cursor: clamped,
    steps: run.steps.map((step, index) => stepView(step, index, clamped)),
    sessions: Object.fromEntries(
      sessionsOf(run).map((session) => [session, sessionState(run, session, clamped)]),
    ),
    locks: latest ? latest.locks : run.db === "mysql" ? [] : null,
    state: latest?.state ?? initial,
  };
}

/** Deadlock errors: MySQL ER_LOCK_DEADLOCK 1213 (SQLSTATE 40001), PostgreSQL 40P01. */
export function isDeadlockError(step: RecordedStep): boolean {
  return step.errorCode === "1213" || step.sqlstate === "40P01";
}
