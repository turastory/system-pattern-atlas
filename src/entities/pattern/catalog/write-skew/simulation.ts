/**
 * Write skew simulation. Nothing here is simulated in the usual sense: every run is a recorded
 * run on a real PostgreSQL 17 or MySQL 8.4 server (research/verify/write-skew/results.tsv,
 * turned into verifiedRuns.ts). This module only replays a run step by step.
 *
 * The interleaving is the same for every run: T1 and T2 begin, both read, both write
 * (only if their read allows it), T1 commits, T2 commits.
 */

export type Database = "postgresql" | "mysql";
export type Scenario = "doctors" | "booking" | "booking-empty";
export type Isolation = "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";
export type Session = "T1" | "T2";
export type Action = "begin" | "read" | "write" | "commit";
export type StepResult = "ok" | "ok-after-wait" | "error" | "error-after-wait" | "skipped";

export interface RecordedStep {
  readonly session: string;
  readonly action: string;
  readonly statement: string;
  readonly result: string;
  /** Rows the read returned. */
  readonly rows: number | null;
  readonly sqlstate: string;
  /** MySQL error number; empty for PostgreSQL. */
  readonly errorCode: string;
  readonly message: string;
  /** Set when the statement finished during a later step (it waited for a lock until then). */
  readonly finishedAtStep: number | null;
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly scenario: string;
  readonly isolation: string;
  readonly lockingRead: boolean;
  readonly steps: readonly RecordedStep[];
  readonly final: {
    readonly invariant: string;
    /** Doctors on call, or bookings that overlap the requested slot. */
    readonly count: number;
    readonly state: string;
  } | null;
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
  readonly lockingRead: boolean;
}

export function findRun(data: VerifiedData, key: RunKey): RecordedRun {
  const run = data.runs.find(
    (item) =>
      item.db === key.db &&
      item.scenario === key.scenario &&
      item.isolation === key.isolation &&
      item.lockingRead === key.lockingRead,
  );
  if (!run) throw new Error(`no recorded run for ${JSON.stringify(key)}`);
  return run;
}

/** How a step looks after `cursor` steps have been issued. */
export type StepView =
  | { readonly kind: "pending" }
  | { readonly kind: "waiting" }
  | { readonly kind: "done"; readonly waited: boolean; readonly finishedAtStep: number }
  | { readonly kind: "failed"; readonly waited: boolean; readonly finishedAtStep: number }
  | { readonly kind: "skipped"; readonly reason: "condition" | "failed" };

export function stepView(step: RecordedStep, index: number, cursor: number): StepView {
  const issuedAt = index + 1;
  if (issuedAt > cursor) return { kind: "pending" };
  const finishedAtStep = step.finishedAtStep ?? issuedAt;
  if (finishedAtStep > cursor) return { kind: "waiting" };
  const waited = finishedAtStep !== issuedAt;
  if (step.result === "skipped")
    return {
      kind: "skipped",
      reason: step.message.startsWith("condition") ? "condition" : "failed",
    };
  if (step.result.startsWith("error")) return { kind: "failed", waited, finishedAtStep };
  return { kind: "done", waited, finishedAtStep };
}

export type SessionState = "idle" | "active" | "waiting" | "committed" | "aborted";

/** Where each transaction stands after `cursor` steps. */
export function sessionState(run: RecordedRun, session: Session, cursor: number): SessionState {
  let state: SessionState = "idle";
  run.steps.forEach((step, index) => {
    if (step.session !== session) return;
    const view = stepView(step, index, cursor);
    if (view.kind === "pending") return;
    if (state === "aborted") return;
    if (view.kind === "waiting") state = "waiting";
    else if (view.kind === "failed") state = "aborted";
    else if (state !== "waiting" && step.action === "commit" && view.kind === "done")
      state = "committed";
    else if (state !== "waiting") state = "active";
  });
  // A failed transaction whose later steps were skipped is still aborted.
  return state;
}

export type Outcome = "anomaly" | "aborted" | "waited" | "waited-aborted";

/**
 * What the run shows once every step has run:
 * - anomaly: both committed and the invariant broke
 * - aborted: the database rejected one transaction with an error
 * - waited: one transaction waited for the other's lock, then saw its write and kept the rule
 * - waited-aborted: one waited, then got an error instead of a result
 */
export function outcomeOf(run: RecordedRun): Outcome {
  const waited = run.steps.some((step) => step.finishedAtStep !== null);
  const failed = run.steps.some((step) => step.result.startsWith("error"));
  if (run.final?.invariant === "broken") return "anomaly";
  if (waited && failed) {
    // The wait that ended in the error (PostgreSQL) or a wait that the deadlock resolved (MySQL).
    const waitEndedInError = run.steps.some((step) => step.result === "error-after-wait");
    return waitEndedInError ? "waited-aborted" : "aborted";
  }
  if (failed) return "aborted";
  return "waited";
}

/** The error that stopped a transaction, if any. */
export function firstError(run: RecordedRun): (RecordedStep & { readonly step: number }) | null {
  const index = run.steps.findIndex((step) => step.result.startsWith("error"));
  const step = run.steps[index];
  return step ? { ...step, step: index + 1 } : null;
}

export const STEP_COUNT = 8;

/** The card loop: PostgreSQL REPEATABLE READ, plain SELECT, the doctors. Both commit, 0 on call. */
export const THUMBNAIL_KEY: RunKey = {
  db: "postgresql",
  scenario: "doctors",
  isolation: "REPEATABLE READ",
  lockingRead: false,
};

export const THUMBNAIL_SCENARIO = {
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  get periodMs() {
    return this.stepMs * STEP_COUNT + this.holdMs;
  },
  /** Reduced motion: the end, with both committed and nobody on call. */
  get stillAtMs() {
    return this.stepMs * STEP_COUNT + 100;
  },
};

/** Steps issued at `timeMs` in the thumbnail loop (0..STEP_COUNT). */
export function thumbnailCursor(timeMs: number): number {
  return Math.min(STEP_COUNT, Math.floor(timeMs / THUMBNAIL_SCENARIO.stepMs));
}
