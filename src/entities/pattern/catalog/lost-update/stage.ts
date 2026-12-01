import {
  outcomeOf,
  STEP_COUNT,
  stepView,
  tickAt,
  type Outcome,
  type RecordedRun,
  type RecordedStep,
  type Session,
  type StepView,
} from "@/entities/pattern/catalog/lost-update/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Steps ---------- */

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

/** The verb of a step, as the badge label shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return "SELECT";
    case "write":
      return "UPDATE";
    default:
      return "COMMIT";
  }
}

/** The recorded SQL as sent; MySQL's two-statement begin shows its isolation part only. */
export function shortStatement(step: RecordedStep): string {
  if (step.action !== "begin") return step.statement;
  const level = /ISOLATION LEVEL ([A-Z ]+?)(;|$)/.exec(step.statement)?.[1] ?? "";
  return step.statement.startsWith("BEGIN")
    ? `BEGIN ISOLATION LEVEL ${level}`
    : `SET TRANSACTION ISOLATION LEVEL ${level}`;
}

/**
 * The badge tone of a step: ink once it ran, amber while it waits for a lock, when the
 * database rejected it or when a version check changed no row, grey before it runs or when it
 * was skipped.
 */
export function stepTone(step: RecordedStep, view: StepView): Tone {
  switch (view.kind) {
    case "pending":
    case "skipped":
      return "idle";
    case "waiting":
    case "failed":
      return "block";
    case "done":
      return step.action === "write" && step.affected === 0 ? "block" : "on";
  }
}

/** The short result next to a badge, or null. */
export type StepNote =
  | { readonly kind: "read"; readonly value: number }
  | { readonly kind: "set"; readonly value: number }
  | { readonly kind: "add" }
  | { readonly kind: "none" }
  | { readonly kind: "wait" }
  | { readonly kind: "error"; readonly code: string }
  | { readonly kind: "skip" };

export function stepNote(step: RecordedStep, view: StepView): StepNote | null {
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
      if (step.action === "read" && step.value !== null) return { kind: "read", value: step.value };
      if (step.action !== "write") return null;
      if (step.affected === 0) return { kind: "none" };
      const literal = /SET value = (\d+)/.exec(step.statement);
      return literal ? { kind: "set", value: Number(literal[1]) } : { kind: "add" };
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
    // A skipped step only inherits the end of the wait before it.
    if (step.result === "skipped") return;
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

/**
 * Steps that touch the table at `cursor`: the one just issued, a wait that just ended, and
 * every wait still open. `begin` touches nothing.
 */
export interface Hop {
  readonly index: number;
  readonly session: Session;
  /** Reads come back from the table; writes and commits go to it. */
  readonly direction: "from-store" | "to-store";
  readonly waiting: boolean;
  readonly failed: boolean;
}

export function activeHops(run: RecordedRun, cursor: number): Hop[] {
  const hops: Hop[] = [];
  run.steps.forEach((step, index) => {
    if (step.action === "begin") return;
    const view = shownView(run, index, cursor);
    const issuedNow = index + 1 === cursor;
    const releasedNow =
      (view.kind === "done" || view.kind === "failed") &&
      view.waited &&
      view.finishedAtStep === cursor;
    if (view.kind === "skipped" || view.kind === "pending") return;
    if (!issuedNow && !releasedNow && view.kind !== "waiting") return;
    hops.push({
      index,
      session: step.session as Session,
      direction: step.action === "read" ? "from-store" : "to-store",
      waiting: view.kind === "waiting",
      failed: view.kind === "failed",
    });
  });
  return hops;
}

/** Whether a session waits for a lock or was rolled back at `cursor` (its lane chip turns amber). */
export function sessionBlocked(run: RecordedRun, session: Session, cursor: number): boolean {
  const state = tickAt(run, cursor).sessions[session].state;
  return state === "waiting" || state === "aborted";
}

/* ---------- The counter row ---------- */

/** An uncommitted write to the row, drawn under the committed values. */
export interface PendingWrite {
  readonly session: Session;
  readonly value: number;
}

export interface CounterView {
  /** Committed `value`, what a new reader sees. */
  readonly value: number;
  /** Committed `version`; only the version fix writes it, so it follows the value there. */
  readonly version: number;
  /** Writes that changed the row and are not committed yet, in step order. */
  readonly pending: readonly PendingWrite[];
  /** A transaction waits for this row's lock. */
  readonly locked: boolean;
  /** Committed transactions whose write changed the row, each one increment. */
  readonly increments: number;
  /** The counter is smaller than the increments that committed. */
  readonly lost: boolean;
}

/** Rows the table keeps room for: the committed row and up to two uncommitted writes. */
export const TABLE_SLOTS = 3;

export function counterAt(run: RecordedRun, cursor: number): CounterView {
  const tick = tickAt(run, cursor);
  const value = tick.committed;
  const pending: PendingWrite[] = [];
  let increments = 0;
  for (const session of ["T1", "T2"] as const) {
    const view = tick.sessions[session];
    if (view.wrote === null) continue;
    if (view.state === "committed") increments += 1;
    else if (view.state !== "aborted") pending.push({ session, value: view.wrote });
  }
  const locked = tick.steps.some((view) => view.kind === "waiting");
  return {
    value,
    version: run.fix === "version" ? value : 0,
    pending,
    locked,
    increments,
    lost: increments > value,
  };
}

/* ---------- Outcome ---------- */

/**
 * What the run shows so far, for the value under the table:
 * - running: nothing decided yet
 * - waiting: a transaction waits for the row lock
 * - serialization / deadlock: the database rolled one transaction back (40001, or 1213 in InnoDB)
 * - conflict: the version check changed no row
 * - lost / both: every step ran; the counter missed an increment, or kept both
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "waiting"; readonly session: Session }
  | {
      readonly kind: "serialization" | "deadlock";
      readonly session: Session;
      readonly code: string;
      readonly afterWait: boolean;
    }
  | { readonly kind: "conflict"; readonly session: Session }
  | { readonly kind: "lost" }
  | { readonly kind: "both" };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const views = run.steps.map((step, index) => ({ step, view: shownView(run, index, cursor) }));
  const failed = views.find(({ view }) => view.kind === "failed");
  if (failed && failed.view.kind === "failed") {
    const { step } = failed;
    return {
      kind: step.errorCode === "1213" ? "deadlock" : "serialization",
      session: step.session as Session,
      code: step.errorCode || step.sqlstate,
      afterWait: failed.view.waited,
    };
  }
  const conflict = views.find(
    ({ step, view }) => view.kind === "done" && step.action === "write" && step.affected === 0,
  );
  if (conflict) return { kind: "conflict", session: conflict.step.session as Session };
  const waiting = views.find(({ view }) => view.kind === "waiting");
  if (waiting) return { kind: "waiting", session: waiting.step.session as Session };
  if (cursor < STEP_COUNT) return { kind: "running" };
  return outcomeOf(run) === "lost" ? { kind: "lost" } : { kind: "both" };
}

/** Tone of the outcome value: red for the lost increment, amber for a rejection or a lock wait. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "lost":
      return "fail";
    case "running":
      return "idle";
    case "both":
      return "on";
    default:
      return "block";
  }
}

/** Tone of a finished run, for the dots on the option buttons. */
export const RUN_TONE: Record<Outcome, Tone> = {
  lost: "fail",
  both: "on",
  aborted: "block",
  conflict: "block",
};
