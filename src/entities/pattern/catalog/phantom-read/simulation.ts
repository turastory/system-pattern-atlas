/*
 * Thumbnail scenario (THUMBNAIL_KEY below): MySQL 8.4 InnoDB, REPEATABLE READ (its default),
 * a plain range query followed by an UPDATE on the same range.
 * - Start: orders 1 and 2 fall on 2026-12-01; T1's plain SELECT returns 1,2.
 * - Event: T2 inserts order 4 for the same day and commits; T1 then runs
 *   UPDATE ... SET settled = true on the range (no read in between).
 * - Notice: the UPDATE changes 3 rows, and T1's next plain SELECT suddenly returns 1,2,4.
 */

/**
 * Phantom read simulation. Every run is a recorded run on a real PostgreSQL 17 or MySQL 8.4
 * server (research/verify/phantom-read/results.tsv, turned into verifiedRuns.ts). This module
 * only replays a run step by step.
 *
 * The interleaving is the same for every run: T1 and T2 begin, T1 runs the range query for
 * 2026-12-01, T2 inserts order 4 on that day, T2 commits, T1 runs its second statement on the
 * range, T1 runs a plain range query once more, T1 commits. Parameters: `db`, `isolation`
 * (the SQL level name) and `mode` (T1's first read and its second statement):
 * - plain:                 plain SELECT, plain SELECT
 * - plain-then-for-update: plain SELECT, SELECT ... FOR UPDATE
 * - for-update:            SELECT ... FOR UPDATE, SELECT ... FOR UPDATE
 * - update:                plain SELECT, UPDATE orders SET settled = true on the range
 */

export type Database = "postgresql" | "mysql";
export type Isolation = "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";
export type Mode = "plain" | "plain-then-for-update" | "for-update" | "update";
export type Session = "T1" | "T2";

export const DATABASES: readonly Database[] = ["postgresql", "mysql"];
export const ISOLATIONS: readonly Isolation[] = [
  "READ COMMITTED",
  "REPEATABLE READ",
  "SERIALIZABLE",
];
export const MODES: readonly Mode[] = ["plain", "plain-then-for-update", "for-update", "update"];

/** Orders in the range before step 1 in every run (order 3 is on the next day). */
export const INITIAL_IDS: readonly number[] = [1, 2];
/** The order T2 inserts inside the range. */
export const INSERTED_ID = 4;

export interface RecordedStep {
  readonly session: string;
  /** begin, read, insert, update or commit. */
  readonly action: string;
  readonly statement: string;
  /** ok, ok-after-wait, error, error-after-wait or skipped. */
  readonly result: string;
  /** Order ids a read returned. */
  readonly ids: readonly number[] | null;
  /** Rows an INSERT or UPDATE changed. */
  readonly affected: number | null;
  readonly sqlstate: string;
  readonly errorCode: string;
  readonly message: string;
  /** Set when the statement finished during a later step (it waited for a lock until then). */
  readonly finishedAtStep: number | null;
  /** Committed order ids in the range that a new reader saw at the end of this step. */
  readonly committed: readonly number[];
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly isolation: string;
  readonly mode: string;
  readonly steps: readonly RecordedStep[];
  readonly final: {
    /** phantom: T1's range reads did not all return the same ids; stable otherwise. */
    readonly result: string;
    /** Orders in the range after both transactions ended. */
    readonly ids: readonly number[];
    /** Orders T1's UPDATE marked settled (update mode only). */
    readonly settled: readonly number[];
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

export const STEP_COUNT = 8;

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

/** One of T1's range statements once it has returned. */
export interface T1Result {
  /** 1-based step number. */
  readonly step: number;
  readonly action: "read" | "update";
  /** Ids a read returned. */
  readonly ids: readonly number[] | null;
  /** Rows an UPDATE changed. */
  readonly affected: number | null;
  /** Read: it returned ids the first read did not. Update: it changed more rows than that. */
  readonly phantom: boolean;
}

function t1Results(run: RecordedRun, cursor: number): T1Result[] {
  const results: T1Result[] = [];
  let first: readonly number[] | null = null;
  run.steps.forEach((step, index) => {
    if (step.session !== "T1" || (step.action !== "read" && step.action !== "update")) return;
    if (stepView(step, index, cursor).kind !== "done") return;
    const base = first;
    if (step.action === "read" && step.ids) {
      first ??= step.ids;
      results.push({
        step: index + 1,
        action: "read",
        ids: step.ids,
        affected: null,
        phantom: base !== null && step.ids.some((id) => !base.includes(id)),
      });
      return;
    }
    results.push({
      step: index + 1,
      action: "update",
      ids: null,
      affected: step.affected,
      phantom: base !== null && (step.affected ?? 0) > base.length,
    });
  });
  return results;
}

/** Committed order ids in the range a new reader sees after `cursor` steps. */
export function committedAt(run: RecordedRun, cursor: number): readonly number[] {
  if (cursor <= 0) return INITIAL_IDS;
  return run.steps[Math.min(cursor, run.steps.length) - 1]?.committed ?? INITIAL_IDS;
}

/** Everything a stage needs to draw the run after `cursor` steps (0..STEP_COUNT). */
export interface Tick {
  readonly cursor: number;
  readonly steps: readonly StepView[];
  readonly sessions: Readonly<Record<Session, SessionState>>;
  /** T1's range reads and update that have returned, in order. */
  readonly t1: readonly T1Result[];
  readonly committed: readonly number[];
  /** Set once every step has run. */
  readonly outcome: Outcome | null;
}

export function tickAt(run: RecordedRun, cursor: number): Tick {
  const clamped = Math.max(0, Math.min(STEP_COUNT, cursor));
  return {
    cursor: clamped,
    steps: run.steps.map((step, index) => stepView(step, index, clamped)),
    sessions: { T1: sessionState(run, "T1", clamped), T2: sessionState(run, "T2", clamped) },
    t1: t1Results(run, clamped),
    committed: committedAt(run, clamped),
    outcome: clamped === STEP_COUNT ? outcomeOf(run) : null,
  };
}

/**
 * What the run shows once every step has run:
 * - phantom: a later read in T1 returned order 4, or T1's UPDATE changed it
 * - blocked: T2's INSERT waited until T1 committed (InnoDB next-key or gap locks)
 * - hidden: T2's order committed, but T1 never saw or changed it (a snapshot)
 */
export type Outcome = "phantom" | "blocked" | "hidden";

export function outcomeOf(run: RecordedRun): Outcome {
  if (t1Results(run, STEP_COUNT).some((result) => result.phantom)) return "phantom";
  const insert = run.steps.find((step) => step.action === "insert");
  if (insert?.finishedAtStep != null) return "blocked";
  return "hidden";
}

/** The card loop: InnoDB REPEATABLE READ, plain SELECT then UPDATE on the range. */
export const THUMBNAIL_KEY: RunKey = {
  db: "mysql",
  isolation: "REPEATABLE READ",
  mode: "update",
};

export const THUMBNAIL_SCENARIO = {
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  get periodMs() {
    return this.stepMs * STEP_COUNT + this.holdMs;
  },
  /** Reduced motion: the end, with the UPDATE at 3 rows and the last read at 1,2,4. */
  get stillAtMs() {
    return this.stepMs * STEP_COUNT + 100;
  },
};

/** Steps issued at `timeMs` in the thumbnail loop (0..STEP_COUNT). */
export function thumbnailCursor(timeMs: number): number {
  return Math.min(STEP_COUNT, Math.floor(timeMs / THUMBNAIL_SCENARIO.stepMs));
}
