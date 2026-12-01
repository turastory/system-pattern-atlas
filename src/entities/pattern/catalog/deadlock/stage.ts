import {
  isDeadlockError,
  stepView,
  type RecordedRun,
  type RecordedStep,
  type StepView,
} from "@/entities/pattern/catalog/gap-lock/replay";
import {
  outcomeOf,
  total,
  victimOf,
  type Outcome,
} from "@/entities/pattern/catalog/deadlock/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Steps ---------- */

export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "update":
      return "UPDATE";
    case "read":
      return "SELECT";
    case "retry":
      return "RETRY";
    default:
      return "COMMIT";
  }
}

/** Account ids a statement names in `WHERE id = n` or `WHERE id IN (...)`, in that order. */
export function statementIds(statement: string): number[] {
  const list = /WHERE id IN \(([\d, ]+)\)/.exec(statement);
  if (list?.[1]) return list[1].split(",").map((id) => Number(id.trim()));
  const one = /WHERE id = (\d+)/.exec(statement);
  return one ? [Number(one[1])] : [];
}

/** Rows an UPDATE locks: every id it names. Other statements lock nothing here. */
export function lockedIds(step: RecordedStep): number[] {
  return step.action === "update" ? statementIds(step.statement) : [];
}

/** What a step names under its badge: `id=1`, or `id=2..5` for a range. */
export function stepArgument(step: RecordedStep): string | null {
  if (step.action !== "update" && step.action !== "read") return null;
  const ids = statementIds(step.statement);
  const first = ids[0];
  const last = ids.at(-1);
  if (first === undefined || last === undefined) return null;
  return ids.length === 1 ? `id=${first}` : `id=${first}..${last}`;
}

/**
 * The client's error line, cut at the first sentence or DETAIL:
 * `ERROR 1213 (40001): Deadlock found when trying to get lock`, `ERROR 40P01: deadlock detected`.
 */
export function errorLine(step: RecordedStep): string {
  const text = (step.message.split(";")[0] ?? step.message).split(" DETAIL:")[0] ?? "";
  return step.errorCode
    ? `ERROR ${step.errorCode} (${step.sqlstate}): ${text}`
    : `ERROR ${step.sqlstate}: ${text}`;
}

/** The code under a failed badge: the MySQL error number, or the PostgreSQL SQLSTATE. */
export function errorCode(step: RecordedStep): string {
  return step.errorCode || step.sqlstate;
}

/** A COMMIT that PostgreSQL answered with ROLLBACK (the transaction had already failed). */
export function commitRolledBack(step: RecordedStep): boolean {
  return step.action === "commit" && step.message === "command=ROLLBACK";
}

/**
 * The recorded SQL as the statements a client sends, one per part. MySQL's session setup before
 * START TRANSACTION is left out (the isolation level is the server default).
 */
export function statementParts(step: RecordedStep): string[] {
  const parts = step.statement.split("; ");
  const start = parts.indexOf("START TRANSACTION");
  return start > 0 ? parts.slice(start) : parts;
}

/** Ink once it ran, amber while it waits for a lock, red when it failed, grey before. */
export function stepTone(view: StepView): Tone {
  switch (view.kind) {
    case "pending":
      return "idle";
    case "waiting":
      return "block";
    case "failed":
      return "fail";
    case "done":
      return "on";
  }
}

/* ---------- The moment the cycle closes ---------- */

/**
 * The step whose UPDATE closes a wait-for cycle, or null. Its request finds its row held by the
 * other transaction while that one already waits for a row this one holds.
 */
export function closingStep(run: RecordedRun): number | null {
  for (let step = 1; step <= run.steps.length; step += 1) {
    if (lockGraph(run, step, true).cycle) return step;
  }
  return null;
}

/** Share of the closing step during which both requests wait, before the server reacts. */
export const CYCLE_SHARE = 0.5;

/**
 * Where the stage is: `cursor` steps issued and `progress` (0 to 1) into the next one. While the
 * closing step is in its first `CYCLE_SHARE`, the cycle stands: that step's request waits and
 * nothing it set off has happened yet.
 */
export interface Moment {
  readonly cursor: number;
  readonly cycle: boolean;
}

export function momentAt(run: RecordedRun, cursor: number, progress: number): Moment {
  const closing = closingStep(run);
  return { cursor, cycle: closing !== null && cursor === closing && progress < CYCLE_SHARE };
}

/** How each step looks at a moment: the closing request waits while the cycle stands. */
export function viewsAt(run: RecordedRun, moment: Moment): StepView[] {
  return run.steps.map((step, index) => {
    if (!moment.cycle) return stepView(step, index, moment.cursor);
    if (index + 1 === moment.cursor) return { kind: "waiting" };
    return stepView(step, index, moment.cursor - 1);
  });
}

/** A lock wait on a lane, in step positions; `to` is fractional while it is still waiting. */
export interface WaitSpan {
  readonly session: string;
  readonly from: number;
  readonly to: number;
  readonly open: boolean;
}

export function waitSpans(run: RecordedRun, moment: Moment, progress = 0): WaitSpan[] {
  const views = viewsAt(run, moment);
  const spans: WaitSpan[] = [];
  run.steps.forEach((step, index) => {
    const issued = index + 1;
    const view = views[index];
    if (!view || view.kind === "pending") return;
    if (view.kind === "waiting") {
      // While the cycle stands both waits run on; otherwise a wait ends where it was recorded to.
      const now = moment.cursor + progress;
      const to = moment.cycle ? now : Math.min(step.finishedAtStep ?? issued, now);
      spans.push({ session: step.session, from: issued, to, open: true });
    } else if (view.waited) {
      spans.push({ session: step.session, from: issued, to: view.finishedAtStep, open: false });
    }
  });
  return spans;
}

/* ---------- Locks ---------- */

/** Who holds which rows and who waits for which, from the recorded statements. */
export interface LockGraph {
  /** Rows each session holds an exclusive lock on, ascending. */
  readonly holds: Readonly<Record<string, readonly number[]>>;
  /** The row each waiting session asked for and did not get. */
  readonly waits: Readonly<Record<string, number>>;
  /** Every waiting session waits for a row another waiting session holds. */
  readonly cycle: boolean;
}

function sessionNames(run: RecordedRun): string[] {
  return [...new Set(run.steps.map((step) => step.session))].sort();
}

/**
 * The locks after `cursor` steps. With `request`, the step at `cursor` has been sent but nothing
 * it set off has happened: its UPDATE waits if another session holds one of its rows.
 *
 * An UPDATE that ran holds its rows until COMMIT. A deadlock error rolls the whole transaction
 * back and frees its rows; a lock wait timeout (1205) rolls back only the statement, so the rows
 * of earlier statements stay locked. A waiting session waits for the first row of its earliest
 * waiting UPDATE that someone else holds; its later statements queue on its own connection.
 */
export function lockGraph(run: RecordedRun, cursor: number, request = false): LockGraph {
  const sessions = sessionNames(run);
  const settled = request ? cursor - 1 : cursor;
  const held = new Map<string, Set<number>>(sessions.map((name) => [name, new Set<number>()]));
  const waitingUpdates = new Map<string, RecordedStep>();

  run.steps.forEach((step, index) => {
    const mine = held.get(step.session);
    if (!mine) return;
    const view = stepView(step, index, settled);
    if (view.kind === "pending") return;
    if (view.kind === "waiting") {
      if (step.action === "update" && !waitingUpdates.has(step.session))
        waitingUpdates.set(step.session, step);
      return;
    }
    if (step.action === "begin" || step.action === "retry" || step.action === "commit") {
      mine.clear();
      return;
    }
    if (view.kind === "failed") {
      if (isDeadlockError(step)) mine.clear();
      return;
    }
    for (const id of lockedIds(step)) mine.add(id);
  });

  const requested = request ? run.steps[cursor - 1] : undefined;
  if (requested && requested.action === "update" && !waitingUpdates.has(requested.session)) {
    const others = sessions.filter((name) => name !== requested.session);
    const blocked = lockedIds(requested).some((id) =>
      others.some((name) => held.get(name)?.has(id)),
    );
    if (blocked) waitingUpdates.set(requested.session, requested);
  }

  const waits: Record<string, number> = {};
  for (const [session, step] of waitingUpdates) {
    const ids = lockedIds(step);
    const taken = ids.find((id) =>
      sessions.some((name) => name !== session && held.get(name)?.has(id)),
    );
    const id = taken ?? ids[0];
    if (id !== undefined) waits[session] = id;
  }

  const holderOf = (id: number) => sessions.find((name) => held.get(name)?.has(id));
  const waiting = Object.keys(waits);
  const cycle =
    waiting.length >= 2 &&
    waiting.every((session) => {
      const holder = holderOf(waits[session] ?? -1);
      return holder !== undefined && holder !== session && waits[holder] !== undefined;
    });

  return {
    holds: Object.fromEntries(
      sessions.map((name) => [name, [...(held.get(name) ?? [])].sort((a, b) => a - b)]),
    ),
    waits,
    cycle,
  };
}

/** The lock graph at a moment: the cycle as requested, or the settled locks. */
export function graphAt(run: RecordedRun, moment: Moment): LockGraph {
  return lockGraph(run, moment.cursor, moment.cycle);
}

/**
 * Rows each session's current attempt changed so far (InnoDB weighs a victim by this). A
 * transaction a deadlock error rolled back has changed nothing.
 */
export function rowsChanged(run: RecordedRun, moment: Moment): Record<string, number> {
  const views = viewsAt(run, moment);
  const changed: Record<string, number> = Object.fromEntries(
    sessionNames(run).map((name) => [name, 0]),
  );
  run.steps.forEach((step, index) => {
    const view = views[index];
    if (!view || view.kind === "pending" || view.kind === "waiting") return;
    if (step.action === "begin" || step.action === "retry") changed[step.session] = 0;
    else if (view.kind === "failed" && isDeadlockError(step)) changed[step.session] = 0;
    else if (step.action === "update" && view.kind === "done")
      changed[step.session] = (changed[step.session] ?? 0) + (step.affected ?? 0);
  });
  return changed;
}

/* ---------- Outcome ---------- */

/**
 * What the run shows so far, for the value beside the cycle:
 * - running:  no wait yet
 * - waiting:  one transaction waits for the other, no cycle
 * - cycle:    each waits for the other; the server has not reacted yet
 * - deadlock: the server broke the cycle; `ms` is how long the request that closed it took
 * - timeout:  detection is off and statements gave up with 1205
 * - queued:   every step ran; one transaction waited its turn and nothing failed
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "waiting"; readonly session: string }
  | { readonly kind: "cycle" }
  | {
      readonly kind: "deadlock";
      readonly victim: string;
      readonly code: string;
      readonly sqlstate: string;
      readonly ms: number;
    }
  | { readonly kind: "timeout"; readonly sessions: readonly string[]; readonly ms: number }
  | { readonly kind: "queued"; readonly session: string };

export function liveOutcome(run: RecordedRun, moment: Moment): LiveOutcome {
  if (moment.cycle) return { kind: "cycle" };
  const views = viewsAt(run, moment);
  const closing = closingStep(run);
  const closer = closing === null ? undefined : run.steps[closing - 1];
  const victim = victimOf(run);
  if (victim && (views[victim.step - 1]?.kind ?? "pending") === "failed") {
    const step = run.steps[victim.step - 1];
    return {
      kind: "deadlock",
      victim: victim.session,
      code: victim.code,
      sqlstate: step?.sqlstate ?? "",
      ms: closer?.elapsedMs ?? victim.elapsedMs,
    };
  }
  const timedOut = run.steps.filter(
    (step, index) => step.errorCode === "1205" && views[index]?.kind === "failed",
  );
  if (timedOut.length > 0) {
    return {
      kind: "timeout",
      sessions: timedOut.map((step) => step.session),
      ms: closer?.elapsedMs ?? 0,
    };
  }
  const waited = run.steps
    .map((step, index) => ({ step, view: views[index] }))
    .filter(({ view }) => view?.kind === "waiting" || (view?.kind === "done" && view.waited));
  const first = waited[0];
  if (first) {
    if (moment.cursor < run.steps.length) return { kind: "waiting", session: first.step.session };
    return { kind: "queued", session: first.step.session };
  }
  return { kind: "running" };
}

/** The outcome kind a finished run ends with, from simulation.ts's reading of the run. */
export function endKind(run: RecordedRun): LiveOutcome["kind"] {
  const outcome: Outcome = outcomeOf(run);
  return outcome === "retried" ? "deadlock" : outcome;
}

/** Red once the server broke the cycle or a statement timed out, amber while anyone waits. */
export function outcomeTone(kind: LiveOutcome["kind"]): Tone {
  switch (kind) {
    case "deadlock":
    case "timeout":
      return "fail";
    case "cycle":
    case "waiting":
      return "block";
    case "queued":
      return "on";
    default:
      return "idle";
  }
}

/** Committed balances of the two accounts the transfers move money between, and the total. */
export function balancesAt(run: RecordedRun, cursor: number) {
  const latest = cursor > 0 ? run.steps[cursor - 1] : undefined;
  const state = latest?.state ?? run.steps[0]?.state ?? [];
  const balance = (id: number) => state.find((row) => row.id === id)?.value ?? 0;
  return { 1: balance(1), 2: balance(2), total: total(state) };
}

/* ---------- Lock order, many transfers ---------- */

/**
 * The snippet check on MySQL 8.4.13 (research/verify/deadlock/verify-snippets.log and
 * research/claims/deadlock.tsv c27): 200 concurrent transfers between two accounts, retried on
 * 1213. Locking in call order needed 184 retries; locking by id needed none (the review run's
 * INNODB_METRICS lock_deadlocks delta was 0).
 */
export const ORDER_CHECK = {
  engine: "mysql",
  transfers: 200,
  retries: { "call-order": 184, "id-order": 0 },
} as const;

export type LockOrder = keyof typeof ORDER_CHECK.retries;

/**
 * The code that ended `session`'s request for `row` (1213, 40P01 or 1205), while that attempt is
 * still open; null once the session committed or retried, or when no request for it failed.
 */
export function isCutBy(
  run: RecordedRun,
  moment: Moment,
  session: string,
  row: number,
): string | null {
  const views = viewsAt(run, moment);
  let cut: string | null = null;
  run.steps.forEach((step, index) => {
    const view = views[index];
    if (step.session !== session || !view || view.kind === "pending" || view.kind === "waiting")
      return;
    if (view.kind === "failed" && lockedIds(step).includes(row)) cut = errorCode(step);
    else if (view.kind === "done" && (step.action === "commit" || step.action === "retry"))
      cut = null;
  });
  return cut;
}
