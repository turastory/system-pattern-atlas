import {
  INITIAL_IDS,
  INSERTED_ID,
  stepView,
  tickAt,
  type RecordedRun,
  type RecordedStep,
  type Session,
  type StepView,
  type T1Result,
} from "@/entities/pattern/catalog/phantom-read/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Steps ---------- */

/** The verb of a step, as the label next to its badge shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return "SELECT";
    case "insert":
      return "INSERT";
    case "update":
      return "UPDATE";
    default:
      return "COMMIT";
  }
}

/** Whether a read locks what it reads (`SELECT ... FOR UPDATE`). */
export function isLockingRead(step: RecordedStep): boolean {
  return step.action === "read" && step.statement.endsWith("FOR UPDATE");
}

/** The recorded SQL, shortened to one line. */
export function shortStatement(step: RecordedStep): string {
  switch (step.action) {
    case "begin": {
      const level = /ISOLATION LEVEL ([A-Z ]+?)(;|$)/.exec(step.statement)?.[1] ?? "";
      return step.statement.startsWith("BEGIN")
        ? `BEGIN ISOLATION LEVEL ${level}`
        : `SET TRANSACTION ISOLATION LEVEL ${level}`;
    }
    case "read":
      return `SELECT id … WHERE created_at 12-01${isLockingRead(step) ? " FOR UPDATE" : ""}`;
    case "insert":
      return "INSERT … VALUES (4, '2026-12-01 15:00', …)";
    case "update":
      return "UPDATE … SET settled = true WHERE created_at 12-01";
    default:
      return step.statement;
  }
}

/**
 * The badge tone of a step: ink once it ran, amber while it waits for a lock, grey before it
 * runs. Red is kept for the phantom.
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

/** T1's result for the step at `index` (0-based), once it returned. */
export function t1ResultAt(results: readonly T1Result[], index: number): T1Result | null {
  return results.find((result) => result.step === index + 1) ?? null;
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
    const open = finished > cursor;
    const to = open ? Math.min(finished, cursor + progress) : finished;
    // A later statement of the same session queued behind the wait adds nothing new.
    if (issued < covered) return;
    covered = finished;
    spans.push({ session: step.session as Session, from: issued, to, open });
  });
  return spans;
}

/**
 * Steps that reach the table at `cursor`: the one just issued, a wait that just ended, and
 * every wait still open. `begin` touches nothing.
 */
export interface Hop {
  readonly index: number;
  readonly session: Session;
  /** Reads come back from the table; inserts, updates and commits go to it. */
  readonly direction: "from-store" | "to-store";
  readonly waiting: boolean;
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
    });
  });
  return hops;
}

/* ---------- The table ---------- */

/** The orders the runs seed or insert, in `created_at` index order. */
export const ORDERS = [
  { id: 1, createdAt: "12-01 09:00", inRange: true },
  { id: 2, createdAt: "12-01 13:00", inRange: true },
  { id: INSERTED_ID, createdAt: "12-01 15:00", inRange: true },
  { id: 3, createdAt: "12-02 10:00", inRange: false },
] as const;

export interface RowView {
  readonly id: number;
  readonly createdAt: string;
  /** The order is not in the table yet (its slot is empty, or a lock holds the gap). */
  readonly absent: boolean;
  readonly inRange: boolean;
  /** `settled` after T1's UPDATE, null when the run has no UPDATE. */
  readonly settled: boolean | null;
  /** Session holding an uncommitted write to this row. */
  readonly pending: Session | null;
  /** T2's INSERT of this row waits for T1's lock. */
  readonly waiting: boolean;
  /** InnoDB holds a next-key lock over this empty slot. */
  readonly gapLock: boolean;
  /** Whether T1's latest range statement returned (or changed) this row; null before it ran. */
  readonly seen: boolean | null;
  /** T1 saw it later but not in its first read. */
  readonly phantom: boolean;
  readonly tone: Tone;
}

export interface StoreView {
  readonly rows: readonly RowView[];
  /** Order ids in the range a new reader would see now. */
  readonly committed: readonly number[];
}

/** The ids T1's latest range statement returned or changed, or null before the first one. */
function latestSeen(run: RecordedRun, results: readonly T1Result[]): readonly number[] | null {
  const last = results.at(-1);
  if (!last) return null;
  if (last.action === "read") return last.ids ?? [];
  return run.final?.settled ?? [];
}

/** Whether T1 holds the range lock T2's INSERT waited for, after `cursor` steps. */
export function rangeLocked(run: RecordedRun, cursor: number): boolean {
  const insert = run.steps.findIndex((step) => step.action === "insert");
  const waited = run.steps[insert]?.finishedAtStep ?? null;
  if (waited === null) return false;
  // The insert waited until T1 committed, so T1's first range read took the lock.
  const firstRead = run.steps.findIndex((step) => step.session === "T1" && step.action === "read");
  return cursor >= firstRead + 1 && cursor < waited;
}

/** The orders table after `cursor` steps. */
export function storeAt(run: RecordedRun, cursor: number): StoreView {
  const tick = tickAt(run, cursor);
  const first = tick.t1.find((result) => result.action === "read")?.ids ?? INITIAL_IDS;
  const seen = latestSeen(run, tick.t1);
  const insertIndex = run.steps.findIndex((step) => step.action === "insert");
  const insertView = tick.steps[insertIndex];
  const inserted = insertView?.kind === "done";
  const insertWaiting = insertView?.kind === "waiting";
  const t2Committed = tick.sessions.T2 === "committed";
  const t1Committed = tick.sessions.T1 === "committed";
  const update = tick.t1.find((result) => result.action === "update");
  const settledIds = update ? (run.final?.settled ?? []) : [];
  const hasUpdate = run.steps.some((step) => step.action === "update");
  const locked = rangeLocked(run, tick.cursor);

  const rows = ORDERS.map((order): RowView => {
    const isNew = order.id === INSERTED_ID;
    const absent = isNew && !inserted;
    const touched = settledIds.includes(order.id);
    const pending: Session | null =
      isNew && inserted && !t2Committed ? "T2" : touched && !t1Committed ? "T1" : null;
    const rowSeen = !order.inRange || absent || seen === null ? null : seen.includes(order.id);
    const phantom = rowSeen === true && !first.includes(order.id);
    const waiting = isNew && insertWaiting;
    const gapLock = isNew && absent && locked && !waiting;
    const tone: Tone = phantom
      ? "fail"
      : waiting || gapLock
        ? "block"
        : !order.inRange || absent
          ? "idle"
          : "on";
    return {
      id: order.id,
      createdAt: order.createdAt,
      absent,
      inRange: order.inRange,
      settled: hasUpdate && !absent ? touched : null,
      pending,
      waiting,
      gapLock,
      seen: rowSeen,
      phantom,
      tone,
    };
  });
  return { rows, committed: tick.committed };
}

/* ---------- Outcome ---------- */

/**
 * What the run shows so far, for the value under the table:
 * - phantom: a later read in T1 returned order 4, or its UPDATE changed it
 * - blocked: T2's INSERT waits, or waited, for T1's range lock (InnoDB)
 * - hidden: order 4 is committed, but T1's statements after that still don't return it
 * - running: nothing decided yet
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "phantom"; readonly first: T1Result; readonly result: T1Result }
  | { readonly kind: "blocked"; readonly done: boolean }
  | { readonly kind: "hidden"; readonly seen: readonly number[] };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const tick = tickAt(run, cursor);
  const phantom = tick.t1.find((result) => result.phantom);
  const first = tick.t1[0];
  if (phantom && first) return { kind: "phantom", first, result: phantom };
  const insertIndex = run.steps.findIndex((step) => step.action === "insert");
  const insertView = tick.steps[insertIndex];
  if (insertView?.kind === "waiting") return { kind: "blocked", done: false };
  if (insertView?.kind === "done" && insertView.waited) return { kind: "blocked", done: true };
  const t2Commit = run.steps.findIndex((step) => step.session === "T2" && step.action === "commit");
  const readAfterCommit = tick.t1.some((result) => result.step > t2Commit + 1);
  if (tick.committed.includes(INSERTED_ID) && readAfterCommit) {
    return { kind: "hidden", seen: latestSeen(run, tick.t1) ?? [] };
  }
  return { kind: "running" };
}

/** Tone of the outcome value: red for the phantom, amber for the lock wait. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "phantom":
      return "fail";
    case "blocked":
      return "block";
    case "hidden":
      return "on";
    default:
      return "idle";
  }
}

/** The ids as the stage writes them, e.g. `1,2,4`. */
export function idList(ids: readonly number[]): string {
  return ids.join(",");
}
