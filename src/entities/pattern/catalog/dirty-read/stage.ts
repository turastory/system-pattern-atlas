import {
  committedAt,
  stepView,
  tickAt,
  type Outcome,
  type RecordedRun,
  type RecordedStep,
  type Session,
  type StepView,
  type T2Read,
} from "@/entities/pattern/catalog/dirty-read/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

/** The verb of a step, as the label next to its badge shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "write":
      return "UPDATE";
    case "read":
      return "SELECT";
    case "end":
      return step.statement;
    default:
      return "COMMIT";
  }
}

/**
 * The badge tone of a step: ink once it ran, amber while it waits for a lock, grey before it
 * runs. Red is kept for the dirty value.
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
  run.steps.forEach((step, index) => {
    const issued = index + 1;
    const finished = step.finishedAtStep;
    if (finished === null || finished === issued || issued > cursor) return;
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
  readonly kind: "value" | "write" | "wait";
  readonly text: string;
  readonly tone: Tone;
}

/** The short result of a step: the stock a read returned, what the UPDATE wrote, a wait. */
export function stepNote(run: RecordedRun, index: number, cursor: number): StepNote | null {
  const step = run.steps[index];
  if (!step) return null;
  const view = stepView(step, index, cursor);
  if (view.kind === "waiting") return { kind: "wait", text: "", tone: "block" };
  if (view.kind !== "done") return null;
  if (step.action === "write") return { kind: "write", text: "0", tone: "on" };
  if (step.action !== "read") return null;
  const read = tickAt(run, cursor).reads.find((item) => item.step === index + 1);
  return { kind: "value", text: step.value, tone: read?.dirty ? "fail" : "on" };
}

/**
 * What the run shows so far:
 * - dirty: a read of T2 returned T1's uncommitted 0
 * - blocked: T2's read waits, or waited, for T1 to end
 * - committed-only: T2 has read and saw only committed stock
 * - running: nothing decided yet
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | {
      readonly kind: "dirty";
      readonly read: T2Read;
      /** The committed stock when that read returned. */
      readonly committed: string;
    }
  | { readonly kind: "blocked"; readonly done: boolean }
  | { readonly kind: "committed-only"; readonly read: T2Read };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const tick = tickAt(run, cursor);
  const dirty = tick.reads.find((read) => read.dirty);
  if (dirty) return { kind: "dirty", read: dirty, committed: committedAt(run, dirty.step) };
  const firstRead = run.steps.findIndex((step) => step.action === "read");
  const view = tick.steps[firstRead];
  if (view?.kind === "waiting") return { kind: "blocked", done: false };
  if (view?.kind === "done" && view.waited) return { kind: "blocked", done: true };
  const read = tick.reads[0];
  return read ? { kind: "committed-only", read } : { kind: "running" };
}

/** Tone of the outcome: red for the dirty value, amber for the wait. */
export function outcomeTone(outcome: LiveOutcome | Outcome): Tone {
  const kind = typeof outcome === "string" ? outcome : outcome.kind;
  switch (kind) {
    case "dirty":
      return "fail";
    case "blocked":
      return "block";
    case "committed-only":
      return "on";
    default:
      return "idle";
  }
}
