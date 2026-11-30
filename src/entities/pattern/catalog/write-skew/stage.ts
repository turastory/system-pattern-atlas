import {
  sessionState,
  STEP_COUNT,
  stepView,
  type RecordedRun,
  type RecordedStep,
  type Session,
  type StepView,
} from "@/entities/pattern/catalog/write-skew/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Steps ---------- */

/** The verb of a step, as the badge label shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return "SELECT";
    case "write":
      return step.statement.startsWith("UPDATE") ? "UPDATE" : "INSERT";
    default:
      return "COMMIT";
  }
}

/** The recorded SQL, shortened to one line. */
export function shortStatement(step: RecordedStep): string {
  const forUpdate = step.statement.endsWith("FOR UPDATE") ? " FOR UPDATE" : "";
  switch (step.action) {
    case "begin": {
      const level = /ISOLATION LEVEL ([A-Z ]+?)(;|$)/.exec(step.statement)?.[1] ?? "";
      return step.statement.startsWith("BEGIN")
        ? `BEGIN ISOLATION LEVEL ${level}`
        : `SET SESSION TRANSACTION ISOLATION LEVEL ${level}`;
    }
    case "read":
      return step.statement.includes("doctors")
        ? `SELECT … WHERE on_call${forUpdate}`
        : `SELECT … 12:00-13:00${forUpdate}`;
    case "write": {
      const who = writer(step);
      return step.statement.startsWith("UPDATE")
        ? `UPDATE … SET on_call = false WHERE name = '${who}'`
        : `INSERT … ('${who}', 12:00-13:00)`;
    }
    default:
      return step.statement;
  }
}

/** Who a write is for: Alice (T1) or Bob (T2). */
function writer(step: RecordedStep): string {
  return /'(Alice|Bob)'/.exec(step.statement)?.[1] ?? (step.session === "T1" ? "Alice" : "Bob");
}

/**
 * The badge tone of a step after `cursor` steps: ink once it ran, amber while it waits for a
 * lock or when the database rejected it, grey before it runs or when it was skipped. Red is
 * kept for the broken rule.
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

/** The short result next to a badge (rows read, wait, error code, skip), or null. */
export type StepNote =
  | { readonly kind: "rows"; readonly rows: number }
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
    case "done":
      return step.rows !== null ? { kind: "rows", rows: step.rows } : null;
    default:
      return null;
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
    // A skipped step that follows a wait only inherits the end; the read or write waited.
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
    const view = stepView(step, index, cursor);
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

/* ---------- The table ---------- */

export interface RowView {
  readonly id: string;
  /** Doctor name, or the booked slot. */
  readonly name: string;
  /** `on_call` for a doctor, who booked for a booking, empty for the gap. */
  readonly value: string;
  /** Session holding an uncommitted write to this row. */
  readonly pending: Session | null;
  /** The empty range InnoDB locks for FOR UPDATE and SERIALIZABLE reads. */
  readonly gap: boolean;
  readonly tone: Tone;
}

export interface StoreView {
  readonly rows: readonly RowView[];
  /** Doctors on call, or committed bookings for 12:00-13:00. */
  readonly count: number;
  /** The rule the two transactions should keep: at least 1 on call, at most 1 booking. */
  readonly violated: boolean;
  /** A transaction waits for a lock on these rows (or the gap). */
  readonly locked: boolean;
}

/** Slots on the table, so the stage keeps its height across steps. */
export function storeSlots(scenario: string): number {
  return scenario === "doctors" ? 2 : 3;
}

/**
 * The table after `cursor` steps: committed values, uncommitted writes marked with their
 * session, and the tones that show the rule. At STEP_COUNT the committed values are the
 * recorded final state.
 */
export function storeAt(run: RecordedRun, cursor: number): StoreView {
  const writes = run.steps
    .map((step, index) => ({ step, view: stepView(step, index, cursor) }))
    .filter(({ step, view }) => step.action === "write" && view.kind === "done");
  const status = (session: Session) => sessionState(run, session, cursor);
  const committed = (session: Session) => status(session) === "committed";
  const live = (session: Session) => status(session) !== "aborted";
  const locked = run.steps.some((step, index) => stepView(step, index, cursor).kind === "waiting");

  if (run.scenario === "doctors") {
    const rows = ["Alice", "Bob"].map((name) => {
      const write = writes.find(({ step }) => writer(step) === name)?.step;
      const session = write?.session as Session | undefined;
      const off = session !== undefined && committed(session);
      const pending = session !== undefined && !off && live(session) ? session : null;
      return { name, onCall: !off, pending };
    });
    const count = rows.filter((row) => row.onCall).length;
    const violated = count === 0;
    return {
      count,
      violated,
      locked,
      rows: rows.map((row) => ({
        id: row.name,
        name: row.name,
        value: row.pending ? "false" : String(row.onCall),
        pending: row.pending,
        gap: false,
        tone: violated ? "fail" : locked ? "block" : row.onCall || row.pending ? "on" : "idle",
      })),
    };
  }

  const booked = writes
    .map(({ step }) => ({ name: writer(step), session: step.session as Session }))
    .filter(({ session }) => live(session));
  const count = booked.filter(({ session }) => committed(session)).length;
  const violated = count >= 2;
  const rows: RowView[] = [];
  if (run.scenario === "booking")
    rows.push({
      id: "10:00",
      name: "10:00-11:00",
      value: "",
      pending: null,
      gap: false,
      tone: "idle",
    });
  for (const { name, session } of booked)
    rows.push({
      id: name,
      name: "12:00-13:00",
      value: name,
      pending: committed(session) ? null : session,
      gap: false,
      tone: violated ? "fail" : "on",
    });
  if (locked && rows.length < storeSlots(run.scenario))
    rows.push({
      id: "gap",
      name: "12:00-13:00",
      value: "",
      pending: null,
      gap: true,
      tone: "block",
    });
  return { rows, count, violated, locked };
}

/* ---------- Outcome ---------- */

/**
 * What the run shows so far, for the value next to the table:
 * - broken: both committed and the rule broke
 * - serialization / deadlock: the database rejected one transaction (40001, or 1213 in InnoDB)
 * - blocked: one transaction waits, or waited, for the other's lock
 * - running: nothing decided yet
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "blocked"; readonly session: Session; readonly done: boolean }
  | {
      readonly kind: "serialization" | "deadlock";
      readonly session: Session;
      readonly code: string;
      readonly afterWait: boolean;
    }
  | { readonly kind: "broken" }
  | { readonly kind: "held" };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const views = run.steps.map((step, index) => ({ step, view: stepView(step, index, cursor) }));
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
  const waiting = views.find(({ view }) => view.kind === "waiting");
  if (waiting) return { kind: "blocked", session: waiting.step.session as Session, done: false };
  if (cursor < STEP_COUNT) return { kind: "running" };
  if (run.final?.invariant === "broken") return { kind: "broken" };
  const waited = views.find(
    ({ step, view }) => view.kind === "done" && view.waited && step.result !== "skipped",
  );
  return waited
    ? { kind: "blocked", session: waited.step.session as Session, done: true }
    : { kind: "held" };
}

/** Tone of the outcome value: red for the broken rule, amber for a rejection or a lock wait. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "broken":
      return "fail";
    case "running":
      return "idle";
    case "held":
      return "on";
    default:
      return "block";
  }
}
