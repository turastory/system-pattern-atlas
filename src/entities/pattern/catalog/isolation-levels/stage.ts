import {
  firstError,
  outcomeOf,
  stepView,
  type Outcome,
  type RecordedRun,
  type RecordedStep,
  type StepView,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import type { Anomaly } from "@/entities/pattern/catalog/isolation-levels/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

export type Session = "T1" | "T2";

/* ---------- Steps ---------- */

/**
 * Whether a step's session is still blocked on an earlier statement when the step comes up.
 * Such a step was not sent yet; the recording finishes it after the wait ends.
 */
function blockedAtIssue(run: RecordedRun, index: number): boolean {
  const step = run.steps[index];
  if (!step) return false;
  return run.steps.some(
    (earlier, at) =>
      at < index &&
      earlier.session === step.session &&
      earlier.finishedAtStep !== null &&
      earlier.finishedAtStep > index + 1,
  );
}

/**
 * How a step looks after `cursor` steps. A step of a session that is still blocked on an
 * earlier statement has not been sent yet, so it stays pending until that wait ends.
 */
export function shownView(run: RecordedRun, index: number, cursor: number): StepView {
  const step = run.steps[index];
  if (!step) return { kind: "pending" };
  const blocked = run.steps.some(
    (earlier, at) =>
      at < index &&
      earlier.session === step.session &&
      stepView(earlier, at, cursor).kind === "waiting",
  );
  return blocked ? { kind: "pending" } : stepView(step, index, cursor);
}

/** The verb of a step, as the label over or under its badge shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return / FOR SHARE$/.test(step.statement) ? "FOR SHARE" : "SELECT";
    case "write":
      return step.statement.startsWith("INSERT") ? "INSERT" : "UPDATE";
    case "rollback":
      return "ROLLBACK";
    default:
      return "COMMIT";
  }
}

/**
 * The badge tone of a step: ink once it ran, amber while it waits for a lock or when the
 * database rejected it, grey before it runs or when it was skipped.
 */
export function stepTone(view: StepView): Tone {
  switch (view.kind) {
    case "pending":
    case "skipped":
      return "idle";
    case "waiting":
    case "failed":
      return "block";
    case "done":
      return "on";
  }
}

/** Reads that return rows (their value is a row count) rather than one column of one row. */
export const ROW_READS: ReadonlySet<Anomaly> = new Set<Anomaly>([
  "phantom",
  "phantom-locking-read",
  "write-skew",
]);

/** The short result next to a badge, or null. */
export type StepNote =
  | { readonly kind: "value"; readonly key: string | null; readonly value: string }
  | { readonly kind: "rows"; readonly count: string }
  | { readonly kind: "set"; readonly text: string }
  | { readonly kind: "insert" }
  | { readonly kind: "wait" }
  | { readonly kind: "error"; readonly code: string }
  | { readonly kind: "skip" };

/** The value a write sets, as short text: `= 11`, `x 40, y 60`, `Alice off`. */
function writeText(statement: string): string | null {
  const literal = /^UPDATE kv SET v = (\d+)/.exec(statement);
  if (literal) return `= ${literal[1]}`;
  const swap = /THEN (\d+) ELSE (\d+)/.exec(statement);
  if (swap) return `x ${swap[1]}, y ${swap[2]}`;
  const doctor = /on_call = false WHERE name = '(\w+)'/.exec(statement);
  if (doctor) return `${doctor[1]} off`;
  return null;
}

export function stepNote(scenario: string, step: RecordedStep, view: StepView): StepNote | null {
  switch (view.kind) {
    case "waiting":
      return { kind: "wait" };
    case "failed":
      return { kind: "error", code: step.errorCode || step.sqlstate };
    case "skipped":
      return { kind: "skip" };
    case "pending":
      return null;
    case "done": {
      if (step.action === "read") {
        if (ROW_READS.has(scenario as Anomaly)) return { kind: "rows", count: step.value };
        const key = /WHERE id = '(\w+)'/.exec(step.statement)?.[1] ?? null;
        return { kind: "value", key, value: step.value };
      }
      if (step.action !== "write") return null;
      if (step.statement.startsWith("INSERT")) return { kind: "insert" };
      const text = writeText(step.statement);
      return text ? { kind: "set", text } : null;
    }
  }
}

/** A lock wait on a lane: from the step that waited to where it is now (or ended). */
export interface WaitSpan {
  readonly session: Session;
  readonly from: number;
  /** Step position the wait reaches, fractional while it is still waiting. */
  readonly to: number;
  readonly open: boolean;
}

/** Waits after `cursor` steps plus `progress` (0 to 1) of the next one, in step positions. */
export function waitSpans(run: RecordedRun, cursor: number, progress = 0): WaitSpan[] {
  const spans: WaitSpan[] = [];
  run.steps.forEach((step, index) => {
    const issued = index + 1;
    const finished = step.finishedAtStep;
    if (finished === null || finished === issued || issued > cursor) return;
    // A skipped step, or one sent only after an earlier wait, only inherits that wait's end.
    if (step.result === "skipped" || blockedAtIssue(run, index)) return;
    const open = finished > cursor;
    spans.push({
      session: step.session as Session,
      from: issued,
      to: open ? Math.min(finished, cursor + progress) : finished,
      open,
    });
  });
  return spans;
}

/** Whether a session waits for a lock or was rolled back at `cursor` (its lane chip turns amber). */
export function sessionBlocked(run: RecordedRun, session: Session, cursor: number): boolean {
  return run.steps.some((step, index) => {
    if (step.session !== session) return false;
    const kind = shownView(run, index, cursor).kind;
    return kind === "waiting" || kind === "failed";
  });
}

/* ---------- Outcome ---------- */

/**
 * What the run shows so far, for the value beside the lanes:
 * - running: nothing decided yet
 * - waiting: a transaction waits for the other's lock
 * - error: the database rolled one transaction back (40001, or 1213 for an InnoDB deadlock)
 * - anomaly / hidden / waited: every step ran; see `Outcome` in replay.ts
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "waiting"; readonly session: Session }
  | {
      readonly kind: "error";
      readonly session: Session;
      readonly code: string;
      readonly deadlock: boolean;
      readonly afterWait: boolean;
    }
  | { readonly kind: "anomaly" | "hidden" | "waited" };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const views = run.steps.map((step, index) => ({ step, view: shownView(run, index, cursor) }));
  const failed = views.find(({ view }) => view.kind === "failed");
  if (failed && failed.view.kind === "failed") {
    const { step } = failed;
    return {
      kind: "error",
      session: step.session as Session,
      code: step.errorCode || step.sqlstate,
      deadlock: step.errorCode === "1213",
      afterWait: failed.view.waited,
    };
  }
  const waiting = views.find(({ view }) => view.kind === "waiting");
  if (waiting) return { kind: "waiting", session: waiting.step.session as Session };
  if (cursor < run.steps.length) return { kind: "running" };
  const outcome = outcomeOf(run);
  // An error is always on screen by the end, so only these three remain.
  return { kind: outcome === "anomaly" || outcome === "hidden" ? outcome : "waited" };
}

/** Tone of the outcome value: red when the anomaly happened, amber for a wait or a rollback. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "anomaly":
      return "fail";
    case "running":
      return "idle";
    case "hidden":
      return "on";
    default:
      return "block";
  }
}

/** One cell of the matrix: how a recorded run ended, with the error code when one was rolled back. */
export interface Cell {
  readonly outcome: Outcome;
  /** 40001 (PostgreSQL SQLSTATE) or 1213 (InnoDB deadlock); null without an error. */
  readonly code: string | null;
}

export function cellOf(run: RecordedRun): Cell {
  const error = firstError(run);
  return { outcome: outcomeOf(run), code: error ? error.errorCode || error.sqlstate : null };
}
