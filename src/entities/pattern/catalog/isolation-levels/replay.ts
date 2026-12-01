/**
 * Replays transaction histories recorded on real PostgreSQL and MySQL (InnoDB) servers.
 * Nothing here decides what a database does: every step result comes from a recorded run
 * (research/verify/<slug>/results.tsv, turned into verifiedRuns.ts). Shared by the
 * isolation-levels and snapshot-isolation entries.
 *
 * Recording rules (research/verify/isolation-levels/harness.mjs): one step is issued every
 * 1.5 s; a statement still running when the next step is issued was waiting for a lock, and
 * `finishedAtStep` is the step during which it finished. After a session fails, its later steps
 * are skipped.
 */

export type Database = "postgresql" | "mysql";
export type StepAction = "begin" | "read" | "write" | "commit" | "rollback";

export interface RecordedStep {
  readonly session: string;
  readonly action: string;
  readonly statement: string;
  /** ok, ok-after-wait, error, error-after-wait or skipped. */
  readonly result: string;
  /** What a read returned (a value, a row count, or key=value pairs); empty otherwise. */
  readonly value: string;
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
  readonly steps: readonly RecordedStep[];
  readonly final: {
    /** Whether the anomaly the scenario looks for happened. */
    readonly anomaly: boolean;
    /** The rows after both transactions ended, e.g. x=11. */
    readonly state: string;
    readonly detail: string;
  };
}

export interface VerifiedData {
  readonly date: string;
  readonly versions: Readonly<Record<string, { readonly image: string; readonly version: string }>>;
  readonly runs: readonly RecordedRun[];
}

export function findRun(
  data: VerifiedData,
  key: { readonly db: Database; readonly scenario: string; readonly isolation: string },
): RecordedRun {
  const run = data.runs.find(
    (item) =>
      item.db === key.db && item.scenario === key.scenario && item.isolation === key.isolation,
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

export type SessionState = "idle" | "active" | "waiting" | "committed" | "rolled-back" | "aborted";

/** Where a transaction stands after `cursor` steps. */
export function sessionState(run: RecordedRun, session: string, cursor: number): SessionState {
  let state: SessionState = "idle";
  run.steps.forEach((step, index) => {
    if (step.session !== session || state === "aborted") return;
    const view = stepView(step, index, cursor);
    if (view.kind === "pending") return;
    if (view.kind === "waiting") state = "waiting";
    else if (view.kind === "failed") state = "aborted";
    else if (state === "waiting") return;
    else if (view.kind === "done" && step.action === "commit") state = "committed";
    else if (view.kind === "done" && step.action === "rollback") state = "rolled-back";
    else state = "active";
  });
  return state;
}

/** Session names in the order they first act. */
export function sessionsOf(run: RecordedRun): readonly string[] {
  return [...new Set(run.steps.map((step) => step.session))];
}

/**
 * What a run shows once every step has run:
 * - anomaly: the scenario's anomaly happened
 * - hidden: no wait and no error; the level kept the other transaction's change out of sight
 * - waited: a statement waited for the other transaction's lock, then went on
 * - aborted: the database rolled one transaction back without making it wait first
 * - waited-aborted: a statement waited, then got an error instead of a result
 */
export type Outcome = "anomaly" | "hidden" | "waited" | "aborted" | "waited-aborted";

export function outcomeOf(run: RecordedRun): Outcome {
  if (run.final.anomaly) return "anomaly";
  const waited = run.steps.some((step) => step.finishedAtStep !== null);
  const failed = run.steps.some((step) => step.result.startsWith("error"));
  if (run.steps.some((step) => step.result === "error-after-wait")) return "waited-aborted";
  if (failed) return "aborted";
  return waited ? "waited" : "hidden";
}

/** The first error a transaction got, if any. */
export function firstError(run: RecordedRun): (RecordedStep & { readonly step: number }) | null {
  const index = run.steps.findIndex((step) => step.result.startsWith("error"));
  const step = run.steps[index];
  return step ? { ...step, step: index + 1 } : null;
}

export interface SessionFrame {
  readonly name: string;
  readonly state: SessionState;
  /** The last value this session read, as of the cursor. */
  readonly lastRead: string | null;
}

/** Everything a stage needs at one tick: the step views, the sessions and, at the end, the outcome. */
export interface Frame {
  readonly cursor: number;
  readonly stepCount: number;
  readonly steps: readonly StepView[];
  readonly sessions: readonly SessionFrame[];
  readonly outcome: Outcome | null;
}

export function frameAt(run: RecordedRun, cursor: number): Frame {
  const at = Math.max(0, Math.min(cursor, run.steps.length));
  const steps = run.steps.map((step, index) => stepView(step, index, at));
  const sessions = sessionsOf(run).map((name) => {
    let lastRead: string | null = null;
    run.steps.forEach((step, index) => {
      const view = steps[index];
      if (step.session === name && step.action === "read" && view?.kind === "done")
        lastRead = step.value;
    });
    return { name, state: sessionState(run, name, at), lastRead };
  });
  return {
    cursor: at,
    stepCount: run.steps.length,
    steps,
    sessions,
    outcome: at === run.steps.length ? outcomeOf(run) : null,
  };
}
