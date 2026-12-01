import {
  contendedStep,
  durationMs,
  errorScope,
  outcomeOf,
  sessionStateAt,
  stepViewAt,
  type Database,
  type Outcome,
  type RecordedRun,
  type RecordedStep,
  type Session,
  type TimedStepView,
} from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

/** A statement that took this long waited for a lock (simulation.ts uses the same bound). */
const WAIT_MS = 200;

/* ---------- The recorded clock ---------- */

/**
 * When a step was sent on the recorded clock. A skipped step (a write after a lock that was not
 * acquired) has no time of its own; it sits halfway between its neighbours, after the error
 * that skipped it.
 */
export function issueClock(run: RecordedRun, index: number): number {
  const step = run.steps[index];
  if (!step) return 0;
  if (step.result !== "skipped") return step.issuedMs;
  let before = 0;
  for (let at = index - 1; at >= 0; at -= 1) {
    const earlier = run.steps[at];
    if (!earlier || earlier.result === "skipped") continue;
    before = Math.max(before, earlier.issuedMs);
    if (earlier.session === step.session)
      before = Math.max(before, earlier.issuedMs + earlier.waitedMs);
  }
  const after = run.steps.slice(index + 1).find((later) => later.result !== "skipped");
  return after ? (before + after.issuedMs) / 2 : before + 50;
}

/** How a step looks at `clock` on the recorded clock (a skipped step waits for its place). */
export function viewAt(run: RecordedRun, index: number, clock: number): TimedStepView {
  const step = run.steps[index];
  if (!step || clock < issueClock(run, index)) return { kind: "pending" };
  return stepViewAt(step, clock);
}

/**
 * The stage plays the recorded clock with every short gap between two statements stretched to
 * `gapMs`, so each step can be read, while a lock held for 1.5 s plays at its real length. Badge
 * x positions follow the same stretched time, so a long wait is a long bar. Values on the stage
 * (waited ms) are always recorded-clock values.
 */
export interface Playback {
  /** Stage time at which each step is sent. */
  readonly issueAt: readonly number[];
  /** Stage time at which the last statement finished. */
  readonly endMs: number;
  /** Recorded clock at a stage time; negative before the first step. */
  readonly clockAt: (stageMs: number) => number;
  /** Stage time at a recorded-clock time. */
  readonly stageAt: (clock: number) => number;
}

export const GAP_MS = 900;
export const LEAD_MS = 600;

export function playback(run: RecordedRun, gapMs = GAP_MS, leadMs = LEAD_MS): Playback {
  const clocks = run.steps.map((_, index) => issueClock(run, index));
  const keys: [number, number][] = [[0, -leadMs]];
  let stage = leadMs;
  clocks.forEach((clock, index) => {
    const previous = clocks[index - 1];
    if (previous !== undefined) stage += Math.max(gapMs, clock - previous);
    keys.push([stage, clock]);
  });
  const lastClock = clocks.at(-1) ?? 0;
  const end = durationMs(run);
  if (end > lastClock) {
    stage += end - lastClock;
    keys.push([stage, end]);
  }
  const issueAt = keys.slice(1, clocks.length + 1).map(([at]) => at);
  const interpolate = (value: number, from: 0 | 1, to: 0 | 1) => {
    const first = keys[0];
    const last = keys.at(-1);
    if (!first || !last) return 0;
    if (value <= first[from]) return first[to] - (first[from] - value);
    if (value >= last[from]) return last[to] + (value - last[from]);
    for (let at = 1; at < keys.length; at += 1) {
      const a = keys[at - 1];
      const b = keys[at];
      if (!a || !b || value > b[from]) continue;
      const span = b[from] - a[from];
      return span === 0 ? b[to] : a[to] + ((value - a[from]) / span) * (b[to] - a[to]);
    }
    return last[to];
  };
  return {
    issueAt,
    endMs: stage,
    clockAt: (stageMs) => interpolate(stageMs, 0, 1),
    stageAt: (clock) => interpolate(clock, 1, 0),
  };
}

/** Steps sent by `clock`, for the status chip. */
export function stepsSent(run: RecordedRun, clock: number): number {
  return run.steps.filter((_, index) => clock >= issueClock(run, index)).length;
}

/* ---------- Steps ---------- */

/** The verb over or under a badge; a locking read shows its locking clause. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "set":
      return "SET";
    case "lock": {
      if (step.statement.includes("SKIP LOCKED")) return "SKIP LOCKED";
      if (step.statement.includes("NOWAIT")) return "NOWAIT";
      return step.statement.includes("FOR SHARE") ? "FOR SHARE" : "FOR UPDATE";
    }
    case "read":
      return "SELECT";
    case "write":
      return "UPDATE";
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

/** SQL broken before WHERE, ORDER BY and the locking clause, at most `chars` per line. */
export function statementLines(text: string, chars: number): string[] {
  const parts = text.split(/ (?=WHERE |ORDER BY |FOR UPDATE|FOR SHARE)/);
  const lines: string[] = [];
  for (const part of parts) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + part.length <= chars)
      lines[lines.length - 1] = `${last} ${part}`;
    else lines.push(part);
  }
  return lines;
}

/** The error as the client printed it, wrapped at spaces to `chars` per line. */
export function errorLines(step: RecordedStep, chars: number): string[] {
  const text = step.message.split(";")[0] ?? step.message;
  const full = step.errorCode
    ? `ERROR ${step.errorCode} (${step.sqlstate}): ${text}`
    : `ERROR ${step.sqlstate}: ${text}`;
  const lines: string[] = [];
  let line = "";
  for (const word of full.split(" ")) {
    if (line && line.length + 1 + word.length > chars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

/** Badge tone: ink once it ran, amber while it waits or when it failed, grey before or skipped. */
export function stepTone(view: TimedStepView): Tone {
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

/** The short result next to a badge, or null. */
export type StepNote =
  | { readonly kind: "rows"; readonly text: string }
  | { readonly kind: "none" }
  | { readonly kind: "write"; readonly text: string }
  | { readonly kind: "wait" }
  | { readonly kind: "error"; readonly code: string }
  | { readonly kind: "skip" };

export function stepNote(step: RecordedStep, view: TimedStepView): StepNote | null {
  switch (view.kind) {
    case "pending":
      return null;
    case "waiting":
      return { kind: "wait" };
    case "failed":
      return { kind: "error", code: step.errorCode || step.sqlstate };
    case "skipped":
      return { kind: "skip" };
    case "done": {
      if (step.action === "lock" || step.action === "read") {
        if (step.rows === "none" || step.rows === "") return { kind: "none" };
        return { kind: "rows", text: rowsNote(step.rows) };
      }
      if (step.action !== "write") return null;
      const minus = /balance - (\d+)/.exec(step.statement);
      if (minus) return { kind: "write", text: `-${minus[1]}` };
      const status = /status = '(\w+)'/.exec(step.statement);
      return status ? { kind: "write", text: status[1] ?? "" } : null;
    }
  }
}

/** "id=1 balance=70" reads as "70" (the balance); a job reads as "id=2". */
function rowsNote(rows: string): string {
  const balance = /balance=(\d+)/.exec(rows);
  return balance ? (balance[1] ?? rows) : rows;
}

/** A lock wait on a lane, on the recorded clock: from the statement sent to now (or its end). */
export interface WaitSpan {
  readonly session: Session;
  readonly index: number;
  readonly from: number;
  /** Where the wait has got to at `clock`. */
  readonly to: number;
  /** Where it ends in the recording. */
  readonly end: number;
  readonly open: boolean;
  /** Recorded ms waited so far. */
  readonly waitedMs: number;
}

export function waitSpans(run: RecordedRun, clock: number): WaitSpan[] {
  const spans: WaitSpan[] = [];
  run.steps.forEach((step, index) => {
    if (step.waitedMs < WAIT_MS || clock < step.issuedMs) return;
    const end = step.issuedMs + step.waitedMs;
    const to = Math.min(end, clock);
    spans.push({
      session: step.session as Session,
      index,
      from: step.issuedMs,
      to,
      end,
      open: clock < end,
      waitedMs: Math.round(to - step.issuedMs),
    });
  });
  return spans;
}

/** The lock wait limit line in the lock-timeout scenario: who it bounds, and where it fires. */
export function waitLimit(
  run: RecordedRun,
  limitMs: number,
): { session: Session; at: number } | null {
  if (run.scenario !== "lock-timeout") return null;
  const step = contendedStep(run);
  return { session: step.session as Session, at: step.issuedMs + limitMs };
}

/** Whether a session waits for a lock or ended with an error at `clock` (its chip turns amber). */
export function sessionBlocked(run: RecordedRun, session: Session, clock: number): boolean {
  const state = sessionStateAt(run, session, clock);
  return state === "waiting" || state === "failed" || state === "rolled-back";
}

/* ---------- The table ---------- */

export type Table = "accounts" | "jobs";

export function tableOf(run: RecordedRun): Table {
  return run.scenario === "skip-locked" || run.scenario === "queue-for-update"
    ? "jobs"
    : "accounts";
}

/** A row lock: FOR UPDATE or a write (`update`), FOR SHARE (`share`). */
export interface LockHold {
  readonly session: Session;
  readonly mode: "update" | "share";
  /**
   * Locked because InnoDB scanned the row, not because the query returned it. Shown only where
   * the run proves it: the other transaction's NOWAIT on that row failed while no returned row
   * held it.
   */
  readonly scanned: boolean;
}

export interface RowView {
  readonly id: number;
  /** accounts.owner; null for jobs. */
  readonly owner: string | null;
  /** Committed balance or status, what a new reader sees. */
  readonly committed: string;
  /** An uncommitted write to the row. */
  readonly pending: { readonly session: Session; readonly value: string } | null;
  readonly holders: readonly LockHold[];
  /** Transactions waiting for this row's lock. */
  readonly waiters: readonly Session[];
}

export interface StoreView {
  readonly table: Table;
  readonly rows: readonly RowView[];
  /**
   * Transactions waiting on a lock that no row here shows as held by the other side (InnoDB
   * REPEATABLE READ: T2's UPDATE of its own job waits for T1). The lane shows the wait.
   */
  readonly offRow: readonly Session[];
}

const SEED: Record<Table, readonly { id: number; owner: string | null; value: string }[]> = {
  // research/verify/pessimistic-locking/run.mjs
  accounts: [
    { id: 1, owner: "alice", value: "100" },
    { id: 2, owner: "bob", value: "100" },
  ],
  jobs: [
    { id: 1, owner: null, value: "queued" },
    { id: 2, owner: null, value: "queued" },
    { id: 3, owner: null, value: "queued" },
  ],
};

interface MutableRow {
  id: number;
  owner: string | null;
  committed: string;
  pending: { session: Session; value: string } | null;
  holders: LockHold[];
  waiters: Session[];
}

/** Rows a statement names: `WHERE id = N`, `owner = 'x'`, or the first queued job. */
function targetIds(step: RecordedStep, rows: readonly MutableRow[]): number[] {
  const id = /WHERE id = (\d+)/.exec(step.statement);
  if (id) return [Number(id[1])];
  const owner = /owner = '(\w+)'/.exec(step.statement);
  if (owner) return rows.filter((row) => row.owner === owner[1]).map((row) => row.id);
  const queued = rows.find((row) => row.committed === "queued");
  return queued ? [queued.id] : [];
}

/** Ids a locking read returned ("id=1 balance=100", "id=2"). */
function returnedIds(step: RecordedStep): number[] {
  return [...step.rows.matchAll(/id=(\d+)/g)].map((match) => Number(match[1]));
}

const other = (session: Session): Session => (session === "T1" ? "T2" : "T1");

function hold(row: MutableRow, lock: LockHold) {
  const held = row.holders.find((item) => item.session === lock.session);
  if (!held) row.holders.push(lock);
  else if (lock.mode === "update" && held.mode === "share")
    row.holders[row.holders.indexOf(held)] = lock;
}

function walk(run: RecordedRun, clock: number, scanned: readonly ScannedLock[]): StoreView {
  const table = tableOf(run);
  const rows: MutableRow[] = SEED[table].map((seed) => ({
    id: seed.id,
    owner: seed.owner,
    committed: seed.value,
    pending: null,
    holders: [],
    waiters: [],
  }));
  const offRow: Session[] = [];
  const aborted = new Set<Session>();
  const release = (session: Session, keep: boolean) => {
    for (const row of rows) {
      if (row.pending?.session === session) {
        if (keep) row.committed = row.pending.value;
        row.pending = null;
      }
      row.holders = row.holders.filter((item) => item.session !== session);
    }
  };
  const blocks = (row: MutableRow, session: Session, mode: "update" | "share") =>
    row.holders.some(
      (item) => item.session !== session && (mode === "update" || item.mode === "update"),
    );

  run.steps.forEach((step, index) => {
    const session = step.session as Session;
    const view = viewAt(run, index, clock);
    if (view.kind === "pending" || view.kind === "skipped") return;
    if (step.action === "lock" || step.action === "write") {
      const mode = step.statement.includes("FOR SHARE") ? "share" : "update";
      if (view.kind === "waiting") {
        const waitedOn = rows.filter(
          (row) => targetIds(step, rows).includes(row.id) && blocks(row, session, mode),
        );
        for (const row of waitedOn) row.waiters.push(session);
        if (waitedOn.length === 0) offRow.push(session);
        return;
      }
      if (view.kind === "failed") {
        if (errorScope(run.db as Database, step) === "transaction") aborted.add(session);
        if (step.errorCode === "1213") release(session, false);
        return;
      }
      const ids = step.action === "lock" ? returnedIds(step) : targetIds(step, rows);
      for (const row of rows) {
        if (!ids.includes(row.id)) continue;
        hold(row, { session, mode, scanned: false });
        if (step.action !== "write") continue;
        const base = row.pending?.session === session ? row.pending.value : row.committed;
        const minus = /balance - (\d+)/.exec(step.statement);
        const status = /status = '(\w+)'/.exec(step.statement);
        const value = minus ? String(Number(base) - Number(minus[1])) : (status?.[1] ?? base);
        row.pending = { session, value };
      }
      for (const lock of scanned) {
        if (lock.stepIndex !== index) continue;
        const row = rows.find((item) => item.id === lock.id);
        if (row) hold(row, { session, mode: "update", scanned: true });
      }
      return;
    }
    if (view.kind === "failed") {
      if (errorScope(run.db as Database, step) === "transaction") aborted.add(session);
      return;
    }
    if (step.action === "commit") release(session, !aborted.has(session));
    else if (step.action === "rollback") release(session, false);
  });

  return { table, rows, offRow };
}

/** A lock the run proves without a returned row: see `LockHold.scanned`. */
interface ScannedLock {
  readonly stepIndex: number;
  readonly id: number;
}

function scannedLocks(run: RecordedRun): ScannedLock[] {
  const found: ScannedLock[] = [];
  run.steps.forEach((step, index) => {
    if (step.action !== "lock" || step.result !== "error" || !step.statement.includes("NOWAIT"))
      return;
    const session = step.session as Session;
    const id = Number(/WHERE id = (\d+)/.exec(step.statement)?.[1]);
    if (!Number.isFinite(id)) return;
    const before = walk(run, step.issuedMs, []);
    if (before.rows.find((row) => row.id === id)?.holders.some((item) => item.session !== session))
      return;
    // The other transaction's latest locking read before this one took the row.
    let holder = -1;
    run.steps.forEach((earlier, at) => {
      if (at < index && earlier.session === other(session) && earlier.action === "lock")
        holder = at;
    });
    if (holder >= 0) found.push({ stepIndex: holder, id });
  });
  return found;
}

/** The table at `clock`: committed values, uncommitted writes, who holds and who waits. */
export function storeAt(run: RecordedRun, clock: number): StoreView {
  return walk(run, clock, scannedLocks(run));
}

/** The committed rows as results.tsv writes the final check. */
export function committedState(store: StoreView): string {
  if (store.table === "accounts") return `balance=${store.rows[0]?.committed ?? ""}`;
  return store.rows.map((row) => `id=${row.id} status=${row.committed}`).join(",");
}

/* ---------- Outcome ---------- */

/** What the run shows so far, for the value under the table. */
export type LiveOutcome =
  | { readonly kind: "running" }
  | {
      readonly kind: "waiting";
      readonly session: Session;
      readonly verb: string;
    }
  | {
      readonly kind: Outcome | "shared";
      readonly code: string;
      /** What T2's locking read returned ("70", "id=2"), when it returned rows. */
      readonly rows: string;
      /** Recorded wait of a later statement (InnoDB REPEATABLE READ UPDATE after SKIP LOCKED). */
      readonly laterWaitMs: number;
    };

export function liveOutcome(run: RecordedRun, clock: number): LiveOutcome {
  const waiting = run.steps.findIndex((_, index) => viewAt(run, index, clock).kind === "waiting");
  const waitingStep = run.steps[waiting];
  if (waitingStep) {
    return {
      kind: "waiting",
      session: waitingStep.session as Session,
      verb: stepVerb(waitingStep),
    };
  }
  const contended = contendedStep(run);
  const contendedView = viewAt(run, contended.step - 1, clock);
  if (contendedView.kind === "pending") return { kind: "running" };
  const outcome = outcomeOf(run);
  const later = run.steps.find(
    (step, index) =>
      index > contended.step - 1 &&
      step.waitedMs >= WAIT_MS &&
      viewAt(run, index, clock).kind !== "pending",
  );
  const laterWaitMs = later ? later.waitedMs : 0;
  const shared = outcome === "granted" && contended.statement.includes("FOR SHARE");
  return {
    kind: shared ? "shared" : outcome,
    code: contended.errorCode || contended.sqlstate,
    rows: contended.result === "ok" ? rowsNote(contended.rows) : "",
    laterWaitMs,
  };
}

/** Amber when a transaction waits or was refused; ink when it went through at once. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "running":
      return "idle";
    case "waiting":
      return "block";
    case "granted":
    case "skipped-to-next":
    case "shared":
      return outcome.laterWaitMs > 0 ? "block" : "on";
    default:
      return "block";
  }
}

/** Tone of a whole run, for the dots on the option buttons. */
export function runTone(run: RecordedRun): Tone {
  return outcomeTone(liveOutcome(run, durationMs(run)));
}
