/*
 * Thumbnail scenario (THUMBNAIL_KEY below): MySQL 8.4 InnoDB, READ UNCOMMITTED, T1 rolls back.
 * - Start: product 1 has stock 1.
 * - Event: T1 sells the last unit (stock 0) but has not committed; T2 reads the stock.
 * - Notice: T2 gets 0 while the committed stock is still 1; T1 rolls back and T2's next read
 *   returns 1, so the 0 it saw never existed.
 */

/**
 * Dirty read simulation. Every run is a recorded run on a real PostgreSQL 17 or MySQL 8.4
 * server (research/verify/dirty-read/results.tsv, turned into verifiedRuns.ts). This module
 * only replays a run step by step.
 *
 * The interleaving is the same for every run: T1 and T2 begin, T1 runs
 * UPDATE products SET stock = stock - 1 (1 to 0), T2 reads the stock, T1 ends (`mode`:
 * ROLLBACK or COMMIT), T2 reads the stock again, T2 commits. Parameters: `db`, `isolation`
 * (the SQL level name) and `mode`.
 */

export type Database = "postgresql" | "mysql";
export type Isolation = "READ UNCOMMITTED" | "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";
export type Mode = "rollback" | "commit";
export type Session = "T1" | "T2";

export const DATABASES: readonly Database[] = ["postgresql", "mysql"];
export const ISOLATIONS: readonly Isolation[] = [
  "READ UNCOMMITTED",
  "READ COMMITTED",
  "REPEATABLE READ",
  "SERIALIZABLE",
];
export const MODES: readonly Mode[] = ["rollback", "commit"];

/** Stock before step 1 in every run, and what T1's UPDATE writes. */
export const INITIAL_STOCK = "1";
export const WRITTEN_STOCK = "0";

export interface RecordedStep {
  readonly session: string;
  /** begin, write, read, end (T1's ROLLBACK or COMMIT) or commit. */
  readonly action: string;
  readonly statement: string;
  /** ok, ok-after-wait, error, error-after-wait or skipped. */
  readonly result: string;
  /** The stock a read returned; empty for other steps. */
  readonly value: string;
  /** Rows the UPDATE changed. */
  readonly affected: number | null;
  readonly sqlstate: string;
  readonly errorCode: string;
  readonly message: string;
  /** Set when the statement finished during a later step (it waited for a lock until then). */
  readonly finishedAtStep: number | null;
  /** The committed stock a new reader saw at the end of this step. */
  readonly committed: string;
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly isolation: string;
  readonly mode: string;
  readonly steps: readonly RecordedStep[];
  readonly final: {
    /** dirty, blocked or committed-only (see Outcome). */
    readonly result: string;
    /** The committed stock after both transactions ended. */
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

export type SessionState = "idle" | "active" | "waiting" | "committed" | "rolled-back" | "aborted";

function sessionState(run: RecordedRun, session: Session, cursor: number): SessionState {
  let state: SessionState = "idle";
  run.steps.forEach((step, index) => {
    if (step.session !== session || state === "aborted" || state === "waiting") return;
    const view = stepView(step, index, cursor);
    if (view.kind === "pending" || view.kind === "skipped") return;
    if (view.kind === "waiting") state = "waiting";
    else if (view.kind === "failed") state = "aborted";
    else if (step.statement === "ROLLBACK") state = "rolled-back";
    else if (step.action === "end" || step.action === "commit") state = "committed";
    else state = "active";
  });
  return state;
}

/** The committed stock a new reader sees after `cursor` steps. */
export function committedAt(run: RecordedRun, cursor: number): string {
  if (cursor <= 0) return INITIAL_STOCK;
  return run.steps[Math.min(cursor, run.steps.length) - 1]?.committed ?? INITIAL_STOCK;
}

/** One of T2's reads once it has returned. */
export interface T2Read {
  /** 1-based step number. */
  readonly step: number;
  readonly value: string;
  /**
   * It returned while T1 was still open, with a value other than the committed stock at that
   * moment: T1's uncommitted write.
   */
  readonly dirty: boolean;
  readonly waited: boolean;
}

function t2Reads(run: RecordedRun, cursor: number): T2Read[] {
  const reads: T2Read[] = [];
  const t1End = run.steps.findIndex((step) => step.action === "end") + 1;
  run.steps.forEach((step, index) => {
    if (step.session !== "T2" || step.action !== "read") return;
    const view = stepView(step, index, cursor);
    if (view.kind !== "done") return;
    reads.push({
      step: index + 1,
      value: step.value,
      dirty: view.finishedAtStep < t1End && step.value !== committedAt(run, view.finishedAtStep),
      waited: view.waited,
    });
  });
  return reads;
}

/** Everything a stage needs to draw the run after `cursor` steps (0..STEP_COUNT). */
export interface Tick {
  readonly cursor: number;
  readonly steps: readonly StepView[];
  readonly sessions: Readonly<Record<Session, SessionState>>;
  /** T2's reads that have returned, in order. */
  readonly reads: readonly T2Read[];
  readonly committed: string;
  /** T1's written stock while T1 is still open, null otherwise. */
  readonly uncommitted: string | null;
  /** Set once every step has run. */
  readonly outcome: Outcome | null;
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
    reads: t2Reads(run, clamped),
    committed: committedAt(run, clamped),
    uncommitted: wrote && sessions.T1 === "active" ? WRITTEN_STOCK : null,
    outcome: clamped === STEP_COUNT ? outcomeOf(run) : null,
  };
}

/**
 * What the run shows once every step has run:
 * - dirty: T2's first read returned T1's uncommitted 0 without waiting
 * - blocked: T2's first read waited until T1 ended (InnoDB SERIALIZABLE reads with FOR SHARE)
 * - committed-only: T2 read only committed values without waiting
 */
export type Outcome = "dirty" | "blocked" | "committed-only";

export function outcomeOf(run: RecordedRun): Outcome {
  const reads = t2Reads(run, STEP_COUNT);
  if (reads.some((read) => read.dirty)) return "dirty";
  if (reads.some((read) => read.waited)) return "blocked";
  return "committed-only";
}

/** The card loop: InnoDB READ UNCOMMITTED, T1 rolls back. */
export const THUMBNAIL_KEY: RunKey = {
  db: "mysql",
  isolation: "READ UNCOMMITTED",
  mode: "rollback",
};

export const THUMBNAIL_SCENARIO = {
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  get periodMs() {
    return this.stepMs * STEP_COUNT + this.holdMs;
  },
  /** Reduced motion: the end, with T2's reads 0 and 1 and the stock back at 1. */
  get stillAtMs() {
    return this.stepMs * STEP_COUNT + 100;
  },
};

/** Steps issued at `timeMs` in the thumbnail loop (0..STEP_COUNT). */
export function thumbnailCursor(timeMs: number): number {
  return Math.min(STEP_COUNT, Math.floor(timeMs / THUMBNAIL_SCENARIO.stepMs));
}
