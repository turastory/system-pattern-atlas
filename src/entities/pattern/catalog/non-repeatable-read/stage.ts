import {
  lockingClause,
  stepView,
  tickAt,
  type Outcome,
  type RecordedRun,
  type RecordedStep,
  type Session,
  type StepView,
  type T1Read,
} from "@/entities/pattern/catalog/non-repeatable-read/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

/** The verb of a step, as the label next to its badge shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return "SELECT";
    case "write":
      return step.statement.startsWith("DELETE") ? "DELETE" : "UPDATE";
    default:
      return "COMMIT";
  }
}

/** The verb with its locking clause, for the caption: `SELECT … FOR SHARE`. */
export function stepStatement(step: RecordedStep): string {
  const clause = lockingClause(step);
  return clause ? `SELECT … ${clause}` : stepVerb(step);
}

/**
 * The badge tone of a step: ink once it ran, amber while it waits for a lock or when it
 * failed, grey before it runs or when it was skipped. Red is kept for the changed value.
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
  let covered = 0;
  run.steps.forEach((step, index) => {
    const issued = index + 1;
    const finished = step.finishedAtStep;
    if (finished === null || finished === issued || issued > cursor) return;
    // A later statement of the same session queued behind the wait adds nothing new.
    if (issued < covered) return;
    covered = finished;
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

export interface StepNote {
  readonly kind: "value" | "write" | "wait" | "error";
  readonly text: string;
  readonly tone: Tone;
}

/** The short result of a step: the price a read returned, what T2 wrote, a wait, an error. */
export function stepNote(run: RecordedRun, index: number, cursor: number): StepNote | null {
  const step = run.steps[index];
  if (!step) return null;
  const view = stepView(step, index, cursor);
  if (view.kind === "waiting") return { kind: "wait", text: "", tone: "block" };
  if (view.kind === "failed")
    return { kind: "error", text: step.errorCode || step.sqlstate, tone: "block" };
  if (view.kind !== "done") return null;
  if (step.action === "write")
    return { kind: "write", text: step.statement.startsWith("DELETE") ? "-1" : "120", tone: "on" };
  if (step.action !== "read" || step.session !== "T1") return null;
  const read = tickAt(run, cursor).reads.find((item) => item.step === index + 1);
  return { kind: "value", text: step.value, tone: read?.changed ? "fail" : "on" };
}

/**
 * What the run shows so far:
 * - non-repeatable: T1's second read returned another value than its first
 * - aborted: T1's second read failed
 * - blocked: T2's write waits, or waited, for T1's shared lock
 * - snapshot: T2 has committed, and T1 read the old value again
 * - running: nothing decided yet
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "non-repeatable"; readonly first: T1Read; readonly second: T1Read }
  | { readonly kind: "aborted"; readonly code: string }
  | { readonly kind: "blocked"; readonly done: boolean }
  | { readonly kind: "snapshot"; readonly value: string; readonly committed: string };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const tick = tickAt(run, cursor);
  const [first, second] = tick.reads;
  if (first && second?.changed) return { kind: "non-repeatable", first, second };
  if (second?.error) return { kind: "aborted", code: second.error };
  const writeIndex = run.steps.findIndex((step) => step.action === "write");
  const view = tick.steps[writeIndex];
  if (view?.kind === "waiting") return { kind: "blocked", done: false };
  if (view?.kind === "done" && view.waited) return { kind: "blocked", done: true };
  if (first && second?.value)
    return { kind: "snapshot", value: second.value, committed: tick.committed };
  return { kind: "running" };
}

/** Tone of the outcome: red for the changed value, amber for a wait or an error. */
export function outcomeTone(outcome: LiveOutcome | Outcome): Tone {
  const kind = typeof outcome === "string" ? outcome : outcome.kind;
  switch (kind) {
    case "non-repeatable":
      return "fail";
    case "aborted":
    case "blocked":
      return "block";
    case "snapshot":
      return "on";
    default:
      return "idle";
  }
}
