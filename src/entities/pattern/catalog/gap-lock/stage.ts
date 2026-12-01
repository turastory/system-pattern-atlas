import {
  stepView,
  type RecordedRun,
  type RecordedStep,
  type StepView,
} from "@/entities/pattern/catalog/gap-lock/replay";
import {
  duplicateRooms,
  gapTickAt,
  indexLock,
  INITIAL_ROWS,
  outcomeOf,
  type IndexLock,
} from "@/entities/pattern/catalog/gap-lock/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Steps ---------- */

/** The verb of a step, as the label over its badge shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return step.statement.endsWith("FOR UPDATE") ? "FOR UPDATE" : "SELECT";
    case "insert":
      return "INSERT";
    default:
      return "COMMIT";
  }
}

/** The values an INSERT writes: id and room. */
export function insertedRow(step: RecordedStep): { id: number; room: number } | null {
  const match = /VALUES \((\d+), (\d+),/.exec(step.statement);
  if (step.action !== "insert" || !match) return null;
  return { id: Number(match[1]), room: Number(match[2]) };
}

/** What a step names under its badge: the read's condition (`room=25`) or the inserted room. */
export function stepArgument(step: RecordedStep): string | null {
  if (step.action === "read") {
    const where = /WHERE (\w+) = ('?\w+'?)/.exec(step.statement);
    return where ? `${where[1]}=${where[2]}` : null;
  }
  const row = insertedRow(step);
  return row ? String(row.room) : null;
}

/** The recorded SQL on one line; MySQL's three BEGIN statements are shortened to the level. */
export function shortStatement(step: RecordedStep): string {
  if (step.action !== "begin") return step.statement;
  const level = /ISOLATION LEVEL ([A-Z ]+?)(;|$)/.exec(step.statement)?.[1] ?? "";
  return step.statement.startsWith("BEGIN")
    ? `BEGIN ISOLATION LEVEL ${level}`
    : `SET TRANSACTION ISOLATION LEVEL ${level}`;
}

/** The client's error line: `ERROR 1213 (40001): Deadlock found when trying to get lock`. */
export function errorLine(step: RecordedStep): string {
  const text = step.message.split(";")[0] ?? step.message;
  return step.errorCode
    ? `ERROR ${step.errorCode} (${step.sqlstate}): ${text}`
    : `ERROR ${step.sqlstate}: ${text}`;
}

/** Ink once it ran, amber while it waits for a lock, red for the deadlock victim, grey before. */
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

/** A lock wait on a lane: from the step that waited to where it is now (or ended). */
export interface WaitSpan {
  readonly session: string;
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
    const to = open ? Math.min(finished, cursor + progress) : finished;
    spans.push({ session: step.session, from: issued, to, open });
  });
  return spans;
}

/* ---------- The index ---------- */

export type IndexName = "idx_room" | "PRIMARY";

/** One index entry: the key the index orders by (room or id) and the row's id. */
export interface Entry {
  readonly key: number;
  readonly id: number;
  /** Session whose INSERT is not committed yet; null for a committed row. */
  readonly writer: string | null;
  /** Its room was committed more than once (the check-then-insert failure). */
  readonly duplicate: boolean;
}

/** A lock as drawn on an index row. */
export interface LockMark {
  readonly session: string;
  /** LOCK_MODE exactly as performance_schema.data_locks reported it. */
  readonly mode: string;
  readonly waiting: boolean;
  readonly insertIntention: boolean;
  /** Entry whose record it locks, or null. */
  readonly record: number | null;
  /** Entry the locked gap comes before (entries.length is the supremum), or null. */
  readonly gapBefore: number | null;
  /**
   * Insert intention only: the key the INSERT is putting in (a waiting one is drawn as a
   * ghost entry there), and the entry it made once granted.
   */
  readonly insertKey: number | null;
  readonly insertEntry: number | null;
}

export interface IndexRow {
  readonly index: IndexName;
  readonly entries: readonly Entry[];
  readonly locks: readonly LockMark[];
}

/** Rows each session inserted and still holds after `cursor` steps (a rolled-back one has none). */
function liveInserts(run: RecordedRun, cursor: number) {
  const tick = gapTickAt(run, cursor);
  const committed = new Set(tick.state.map((row) => row.id));
  const inserts: { id: number; room: number; session: string; committed: boolean }[] = [];
  run.steps.forEach((step, index) => {
    const row = insertedRow(step);
    if (!row || stepView(step, index, cursor).kind !== "done") return;
    if (tick.sessions[step.session] === "failed" && !committed.has(row.id)) return;
    inserts.push({ ...row, session: step.session, committed: committed.has(row.id) });
  });
  return { tick, inserts };
}

/** Indexes the stage draws for a run: idx_room always, PRIMARY when the run locks it. */
export function indexesOf(run: RecordedRun): IndexName[] {
  const primary = run.steps.some((step) =>
    (step.locks ?? []).some((lock) => lock.index === "PRIMARY"),
  );
  return primary ? ["idx_room", "PRIMARY"] : ["idx_room"];
}

/** The insert a waiting insert-intention lock belongs to: that session's waiting INSERT. */
function waitingInsert(run: RecordedRun, cursor: number, session: string) {
  const index = run.steps.findIndex(
    (step, at) =>
      step.session === session &&
      step.action === "insert" &&
      stepView(step, at, cursor).kind === "waiting",
  );
  const step = run.steps[index];
  return step ? insertedRow(step) : null;
}

function keyOf(index: IndexName, row: { id: number; room: number }): number {
  return index === "PRIMARY" ? row.id : row.room;
}

/** The index rows after `cursor` steps, with InnoDB's locks placed on records and gaps. */
export function indexRowsAt(run: RecordedRun, cursor: number): IndexRow[] {
  const { tick, inserts } = liveInserts(run, cursor);
  const locks = tick.locks ?? [];
  const committedRooms = [
    ...INITIAL_ROWS.map((row) => row.value),
    ...inserts.filter((row) => row.committed).map((row) => row.room),
  ];
  const twice = new Set(
    committedRooms.filter((room, index) => committedRooms.indexOf(room) !== index),
  );
  const rows = [
    ...INITIAL_ROWS.map((row) => ({ id: row.id, room: row.value, writer: null as string | null })),
    ...inserts.map((row) => ({
      id: row.id,
      room: row.room,
      writer: row.committed ? null : row.session,
    })),
  ];

  return indexesOf(run).map((index) => {
    const entries: Entry[] = rows
      .map((row) => ({
        key: keyOf(index, row),
        id: row.id,
        writer: row.writer,
        duplicate: index === "idx_room" && row.writer === null && twice.has(row.room),
      }))
      .sort((a, b) => a.key - b.key || a.id - b.id);
    const at = (lock: IndexLock) =>
      lock.key === "supremum"
        ? entries.length
        : entries.findIndex(
            (entry) => entry.key === lock.key && (lock.id === null || entry.id === lock.id),
          );
    const marks = locks
      .filter((row) => row.index === index)
      .map((row): LockMark => {
        const lock = indexLock(row);
        const target = at(lock);
        const base = {
          session: lock.session,
          mode: row.mode,
          waiting: lock.waiting,
          insertIntention: lock.insertIntention,
        };
        if (lock.insertIntention) {
          const pending = lock.waiting ? waitingInsert(run, cursor, lock.session) : null;
          // A granted one: the entry that session put in the gap (the highest key below the lock).
          const own = entries
            .map((entry, position) => ({ entry, position }))
            .filter(
              ({ entry }) =>
                entry.writer === lock.session && (lock.key === "supremum" || entry.key < lock.key),
            )
            .at(-1);
          return {
            ...base,
            record: null,
            gapBefore: target,
            insertKey: pending ? keyOf(index, pending) : null,
            insertEntry: lock.waiting ? null : (own?.position ?? null),
          };
        }
        return {
          ...base,
          record: lock.record ? target : null,
          gapBefore: lock.gap ? target : null,
          insertKey: null,
          insertEntry: null,
        };
      });
    return { index, entries, locks: marks };
  });
}

/* ---------- Outcome ---------- */

/**
 * What the run shows so far, for the value beside the lanes:
 * - deadlock:  a statement got 1213 (InnoDB rolled that transaction back)
 * - duplicate: room 25 is committed twice (no gap lock stopped the second INSERT)
 * - blocked:   an INSERT waits, or waited, for another transaction's lock
 * - free:      every step ran and no statement waited
 * - running:   nothing decided yet
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "free"; readonly inserts: number }
  | { readonly kind: "deadlock"; readonly step: RecordedStep }
  | { readonly kind: "duplicate"; readonly room: number }
  | {
      readonly kind: "blocked";
      readonly done: boolean;
      /** Rooms of the INSERTs that waited, and who held the lock. */
      readonly rooms: readonly number[];
      readonly holder: string;
    };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const tick = gapTickAt(run, cursor);
  const deadlock = run.steps.find(
    (step, index) =>
      (step.errorCode === "1213" || step.sqlstate === "40P01") &&
      stepView(step, index, tick.cursor).kind === "failed",
  );
  if (deadlock) return { kind: "deadlock", step: deadlock };
  const rooms = tick.state.map((row) => row.value);
  const twice = rooms.find((room, index) => rooms.indexOf(room) !== index);
  if (twice !== undefined) return { kind: "duplicate", room: twice };
  const waited = run.steps
    .map((step, index) => ({ step, view: stepView(step, index, tick.cursor) }))
    .filter(
      ({ step, view }) =>
        step.action === "insert" &&
        (view.kind === "waiting" || (view.kind === "done" && view.waited)),
    );
  if (waited.length > 0) {
    const rows = waited.flatMap(({ step }) => insertedRow(step) ?? []);
    // The lock holder is the transaction whose COMMIT let the waits finish.
    const released = waited[0]?.step.finishedAtStep;
    const holder = released ? (run.steps[released - 1]?.session ?? "") : "";
    return {
      kind: "blocked",
      done: waited.every(({ view }) => view.kind === "done"),
      rooms: rows.map((row) => row.room),
      holder,
    };
  }
  if (tick.cursor < run.steps.length) return { kind: "running" };
  return { kind: "free", inserts: run.steps.filter((step) => step.action === "insert").length };
}

/** The outcome kind the finished run ends with, from simulation.ts's reading of the run. */
export function endKind(run: RecordedRun): LiveOutcome["kind"] {
  if (duplicateRooms(run).length > 0) return "duplicate";
  return outcomeOf(run);
}

/** Red for the deadlock and the duplicate, amber for a lock wait. */
export function outcomeTone(kind: LiveOutcome["kind"]): Tone {
  switch (kind) {
    case "deadlock":
    case "duplicate":
      return "fail";
    case "blocked":
      return "block";
    case "free":
      return "on";
    default:
      return "idle";
  }
}

/* ---------- Drawing ---------- */

/**
 * The index line between `from` and `to` at `y`, broken around boxes of width `width` centred
 * on `centres`, so the line runs through the gaps and never under a key.
 */
export function axisPath(
  from: number,
  to: number,
  y: number,
  centres: readonly number[],
  width: number,
): string {
  let d = "";
  let x = from;
  for (const centre of [...centres].sort((a, b) => a - b)) {
    const left = centre - width / 2 - 1;
    if (left > x) d += `M${x} ${y}H${left}`;
    x = Math.max(x, centre + width / 2 + 1);
  }
  if (to > x) d += `M${x} ${y}H${to}`;
  return d;
}
