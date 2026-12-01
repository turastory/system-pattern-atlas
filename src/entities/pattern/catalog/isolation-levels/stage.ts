import {
  firstError,
  outcomeOf,
  stepView,
  type Outcome,
  type RecordedRun,
  type RecordedStep,
  type StepView,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import type {
  Anomaly,
  IsolationLevel,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

export type Session = "T1" | "T2";
export const SESSIONS: readonly Session[] = ["T1", "T2"];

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

/** The recorded SQL as sent; MySQL's two-statement begin shows its isolation part only. */
export function shortStatement(step: RecordedStep): string {
  if (step.action !== "begin") return step.statement;
  const level = /ISOLATION LEVEL ([A-Z ]+?)(;|$)/.exec(step.statement)?.[1] ?? "";
  return step.statement.startsWith("BEGIN")
    ? `BEGIN ISOLATION LEVEL ${level}`
    : `SET TRANSACTION ISOLATION LEVEL ${level}`;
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

/** Tone of a finished run, for the matrix cells and the dots on the option buttons. */
export const RUN_TONE: Record<Outcome, Tone> = {
  anomaly: "fail",
  hidden: "on",
  waited: "block",
  aborted: "block",
  "waited-aborted": "block",
};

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

/**
 * The read history or end state that shows whether the anomaly happened:
 * - reads: what the reading transaction got, in order (dirty read, non-repeatable read,
 *   phantoms, read skew)
 * - state: the row after both transactions ended and how many committed (the write anomalies)
 */
export type Evidence =
  | {
      readonly kind: "reads";
      readonly session: Session;
      readonly rows: boolean;
      readonly reads: readonly { readonly key: string | null; readonly value: string }[];
    }
  | { readonly kind: "state"; readonly state: string; readonly commits: number };

const READ_EVIDENCE: ReadonlySet<Anomaly> = new Set<Anomaly>([
  "dirty-read",
  "non-repeatable-read",
  "phantom",
  "phantom-locking-read",
  "read-skew",
]);

export function evidenceOf(run: RecordedRun): Evidence {
  if (READ_EVIDENCE.has(run.scenario as Anomaly)) {
    const reads = run.steps.filter((step) => step.action === "read" && step.result !== "skipped");
    const session = (reads[0]?.session ?? "T1") as Session;
    return {
      kind: "reads",
      session,
      rows: ROW_READS.has(run.scenario as Anomaly),
      reads: reads.map((step) => ({
        key: /WHERE id = '(\w+)'/.exec(step.statement)?.[1] ?? null,
        value: step.value,
      })),
    };
  }
  const commits = run.steps.filter(
    (step) => step.action === "commit" && step.result.startsWith("ok"),
  ).length;
  return {
    kind: "state",
    state: run.final.state.replaceAll("=", " = ").replaceAll(",", ", "),
    commits,
  };
}

/* ---------- The ANSI table ---------- */

/**
 * Where ANSI SQL-92 lets a phenomenon happen (P1 to P3, broad reading). The standard sets these
 * as minimums: an engine may prevent more. P0, A5A, P4 and A5B are not in its table.
 */
const ANSI_P: Partial<Record<Anomaly, number>> = {
  "dirty-read": 1,
  "non-repeatable-read": 2,
  phantom: 3,
  "phantom-locking-read": 3,
};

const LEVEL_RANK: Record<IsolationLevel, number> = {
  "READ UNCOMMITTED": 1,
  "READ COMMITTED": 2,
  "REPEATABLE READ": 3,
  SERIALIZABLE: 4,
};

/** Whether the ANSI table allows `anomaly` at `level`; null when the table doesn't list it. */
export function ansiAllows(anomaly: Anomaly, level: IsolationLevel): boolean | null {
  const p = ANSI_P[anomaly];
  if (p === undefined) return null;
  // P1 is allowed only at READ UNCOMMITTED, P2 up to READ COMMITTED, P3 up to REPEATABLE READ.
  return LEVEL_RANK[level] <= p;
}
