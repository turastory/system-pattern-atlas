/*
 * Thumbnail scenario (THUMBNAIL_KEY below): MySQL 8.4 InnoDB, REPEATABLE READ, "missing-key".
 * - Start: the room index holds 10, 20, 30. T1 runs SELECT ... WHERE room = 25 FOR UPDATE and
 *   gets no rows, but InnoDB puts an X,GAP lock on the gap (20, 30).
 * - Event: T2 inserts rooms 15 and 35 (other gaps, no wait), then room 25 (into the locked gap).
 * - Notice: the room 25 INSERT waits with an X,GAP,INSERT_INTENTION lock until T1 commits.
 */

/**
 * Gap lock simulation. Every run is a recorded run on a real MySQL 8.4 or PostgreSQL 17 server
 * (research/verify/gap-lock/results.tsv, turned into verifiedRuns.ts); this module replays it
 * and reads the InnoDB lock snapshots into gaps and records a stage can draw.
 *
 * Table: bookings (id PRIMARY KEY, room with the non-unique index idx_room, guest without an
 * index), rows (1, 10, 'a'), (2, 20, 'b'), (3, 30, 'c'). Parameters: `db`,
 * `transaction_isolation` (the MySQL variable; PostgreSQL runs use BEGIN ISOLATION LEVEL with
 * the same level) and `scenario`:
 * - missing-key:       T1 locks room 25 (no rows); T2 inserts rooms 15, 35, 25.
 * - check-then-insert: T1 and T2 both lock room 25, find nothing, and both insert room 25.
 * - insert-intention:  T1 and T2 insert rooms 22 and 27 into the same gap.
 * - pk-equal:          T1 locks id 2 by primary key; T2 inserts room 15, T3 room 25.
 * - index-equal:       T1 locks room 20 through idx_room; same inserts.
 * - no-index:          T1 locks guest 'b' (no index); same inserts.
 */

import {
  findRun,
  isDeadlockError,
  tickAt,
  type LockRow,
  type RecordedRun,
  type RunKey,
  type TableRow,
  type Tick,
  type VerifiedData,
} from "@/entities/pattern/catalog/gap-lock/replay";

export type Database = "mysql" | "postgresql";
/** Values of MySQL's transaction_isolation. */
export type TransactionIsolation = "REPEATABLE-READ" | "READ-COMMITTED";
export type Scenario =
  | "missing-key"
  | "check-then-insert"
  | "insert-intention"
  | "pk-equal"
  | "index-equal"
  | "no-index";

export interface Params {
  readonly db: Database;
  readonly transaction_isolation: TransactionIsolation;
  readonly scenario: Scenario;
}

/** The parameter combinations that were run (the others were not recorded). */
export const RECORDED: readonly Params[] = [
  ...(
    [
      "missing-key",
      "check-then-insert",
      "insert-intention",
      "pk-equal",
      "index-equal",
      "no-index",
    ] as const
  ).map((scenario) => ({
    db: "mysql" as const,
    transaction_isolation: "REPEATABLE-READ" as const,
    scenario,
  })),
  ...(["missing-key", "check-then-insert", "no-index"] as const).map((scenario) => ({
    db: "mysql" as const,
    transaction_isolation: "READ-COMMITTED" as const,
    scenario,
  })),
  ...(["READ-COMMITTED", "REPEATABLE-READ"] as const).flatMap((level) =>
    (["missing-key", "check-then-insert"] as const).map((scenario) => ({
      db: "postgresql" as const,
      transaction_isolation: level,
      scenario,
    })),
  ),
];

/** Committed rows before step 1: id and room. */
export const INITIAL_ROWS: readonly TableRow[] = [
  { id: 1, value: 10 },
  { id: 2, value: 20 },
  { id: 3, value: 30 },
];

export function runKey(params: Params): RunKey {
  return {
    db: params.db,
    isolation: params.transaction_isolation.replace("-", " "),
    scenario: params.scenario,
  };
}

export function runFor(data: VerifiedData, params: Params): RecordedRun {
  return findRun(data, runKey(params));
}

/** A lock as the stage draws it on one index line. */
export interface IndexLock {
  readonly session: string;
  readonly index: string;
  /** The index key the lock sits on (room for idx_room, id for PRIMARY), or "supremum". */
  readonly key: number | "supremum";
  /** Primary key appended to a secondary index entry, when there is one. */
  readonly id: number | null;
  /** Locks the record itself (X, X,REC_NOT_GAP). */
  readonly record: boolean;
  /** Locks the gap before the record (X, X,GAP, insert intention). */
  readonly gap: boolean;
  readonly insertIntention: boolean;
  readonly waiting: boolean;
}

export function indexLock(lock: LockRow): IndexLock {
  const flags = lock.mode.split(",");
  const supremum = lock.data === "supremum pseudo-record";
  const [key, id] = supremum ? [] : lock.data.split(",").map((part) => Number(part.trim()));
  return {
    session: lock.session,
    index: lock.index,
    key: supremum ? "supremum" : (key ?? NaN),
    id: id ?? null,
    // A lock on the supremum covers only the gap after the last record.
    record: !supremum && !flags.includes("GAP"),
    gap: !flags.includes("REC_NOT_GAP"),
    insertIntention: flags.includes("INSERT_INTENTION"),
    waiting: lock.status === "WAITING",
  };
}

/** One tick of a run plus the locks read as gaps and records. */
export interface GapTick extends Tick {
  readonly indexLocks: readonly IndexLock[] | null;
}

export function gapTickAt(run: RecordedRun, cursor: number): GapTick {
  const tick = tickAt(run, cursor, INITIAL_ROWS);
  return { ...tick, indexLocks: tick.locks?.map(indexLock) ?? null };
}

/**
 * What the run shows once every step has run:
 * - deadlock: a statement got 1213 (40001) or 40P01
 * - blocked:  an INSERT waited for another transaction's lock
 * - free:     no statement waited
 */
export type Outcome = "deadlock" | "blocked" | "free";

export function outcomeOf(run: RecordedRun): Outcome {
  if (run.steps.some(isDeadlockError)) return "deadlock";
  if (run.steps.some((step) => step.action === "insert" && step.finishedAtStep !== null)) {
    return "blocked";
  }
  return "free";
}

/** Rooms booked more than once when the run ended (the check-then-insert failure). */
export function duplicateRooms(run: RecordedRun): number[] {
  const rooms = (run.final?.state ?? []).map((row) => row.value);
  return [...new Set(rooms.filter((room, index) => rooms.indexOf(room) !== index))];
}

/** The card loop: InnoDB REPEATABLE READ, a FOR UPDATE on a missing room blocks an INSERT. */
export const THUMBNAIL_KEY: Params = {
  db: "mysql",
  transaction_isolation: "REPEATABLE-READ",
  scenario: "missing-key",
};

export const THUMBNAIL_SCENARIO = {
  /** One step every 900 ms (8 steps), then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  steps: 8,
  get periodMs() {
    return this.stepMs * this.steps + this.holdMs;
  },
  /** Reduced motion: step 6, with T2's room 25 INSERT waiting on T1's gap lock. */
  get stillAtMs() {
    return this.stepMs * 6 + 100;
  },
};

/** Steps issued at `timeMs` in the thumbnail loop (0..8). */
export function thumbnailCursor(timeMs: number): number {
  return Math.min(THUMBNAIL_SCENARIO.steps, Math.floor(timeMs / THUMBNAIL_SCENARIO.stepMs));
}
