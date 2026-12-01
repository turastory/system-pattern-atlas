/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: PostgreSQL table of 4 rows on 1 page. Transaction L opens a REPEATABLE READ snapshot
 *   at tick 1, and a writer updates every row once per tick.
 * - Event: autovacuum at tick 2 removes nothing because L holds the horizon; dead versions pile
 *   up and the table grows to 5 pages while L still reads the first values.
 * - Notice: L commits at tick 4 and that autovacuum removes all 16 dead versions, but the table
 *   keeps its 5 pages; the updates of ticks 5 and 6 reuse the free slots instead of growing.
 */

import {
  innodbConsistentRead,
  innodbPurgeable,
  pgRemovable,
  pgTupleVisible,
  type Database,
  type PgSnapshot,
  type ReadView,
  type RowVersion,
} from "@/snippets/mvcc/mvcc";

/**
 * MVCC simulation: one writer updates every row once per tick while an optional long
 * transaction L holds a snapshot. PostgreSQL writes each new version into the heap and
 * autovacuum removes dead versions older than the horizon; InnoDB updates rows in place, keeps
 * old versions in the undo log and purge discards what no read view needs. The visibility and
 * removal rules come from the TypeScript example (src/snippets/mvcc/mvcc.ts).
 *
 * Model limits: a new PostgreSQL version goes into the lowest free slot, and VACUUM never
 * shortens the table. Real VACUUM returns only wholly empty pages at the end of a table, which
 * none of the measured runs produced. Every tick's writer commits at once, so no transaction is
 * in progress when a snapshot is taken.
 *
 * Real measurements on postgres:17.12 and mysql:8.4.13 are in verifiedRuns.ts.
 */

export type { Database };

export interface LongTransaction {
  /** Tick at which L takes its snapshot, before that tick's update. */
  readonly begin: number;
  /** Tick at which L commits, after that tick's update. */
  readonly end: number;
}

/** Controls, named after the real settings where one exists (src/snippets/mvcc/postgresql.conf). */
export interface SimulationParams {
  readonly db: Database;
  readonly rows: number;
  /** Heap tuples that fit on one 8 kB PostgreSQL page (58 for the 10,000-row table measured). */
  readonly tuplesPerPage: number;
  /** Ticks between autovacuum checks of the table (PostgreSQL). */
  readonly autovacuum_naptime: number;
  readonly autovacuum_vacuum_threshold: number;
  readonly autovacuum_vacuum_scale_factor: number;
  readonly longTransaction: LongTransaction | null;
  /** Ticks after which a manual VACUUM runs whatever the thresholds say. */
  readonly vacuumTicks: readonly number[];
  readonly ticks: number;
}

export const DEFAULT_PARAMS: SimulationParams = {
  db: "postgresql",
  rows: 4,
  tuplesPerPage: 4,
  autovacuum_naptime: 2,
  autovacuum_vacuum_threshold: 2,
  autovacuum_vacuum_scale_factor: 0.2,
  longTransaction: { begin: 1, end: 4 },
  vacuumTicks: [],
  ticks: 8,
};

export const THUMBNAIL: SimulationParams = { ...DEFAULT_PARAMS, ticks: 6 };

/** The transaction that inserted the rows; updates take ids after it. */
export const INSERT_XID = 100;

/** A PostgreSQL heap slot holding one row version. */
export interface HeapVersion {
  readonly row: number;
  readonly value: number;
  readonly xmin: number;
  readonly xmax: number | null;
}

/** An InnoDB row: the clustered index record and its undo chain, newest first. */
export interface InnodbRow {
  readonly row: number;
  /** current version first, then undo log records (DB_ROLL_PTR order). */
  readonly chain: readonly RowVersion<number>[];
}

export interface VacuumRun {
  readonly removed: number;
  /** "dead but not yet removable" in VACUUM VERBOSE. */
  readonly deadNotRemovable: number;
}

/** What a reader of row 0 gets: the value and how many versions it had to read. */
export interface ReadResult {
  readonly value: number | null;
  readonly versionsRead: number;
}

export interface Frame {
  readonly tick: number;
  /** Transaction id of this tick's update (null at tick 0). */
  readonly writerXid: number | null;
  readonly longOpen: boolean;
  /** Oldest snapshot still running: below it, a deleted version is invisible to everyone. */
  readonly horizon: number;
  // PostgreSQL
  readonly heap: readonly (HeapVersion | null)[];
  readonly pages: number;
  readonly liveTuples: number;
  readonly deadTuples: number;
  /** The autovacuum run of this tick, or null when it did not run. */
  readonly vacuum: VacuumRun | null;
  // InnoDB
  readonly innodbRows: readonly InnodbRow[];
  /** Update transactions whose undo logs purge has not discarded (History list length). */
  readonly historyListLength: number;
  /** Undo records discarded by purge this tick. */
  readonly purged: number;
  // Readers of row 0
  readonly longRead: ReadResult | null;
  readonly freshRead: ReadResult;
}

const pagesFor = (slots: number, perPage: number) => Math.max(1, Math.ceil(slots / perPage));

export function simulate(params: SimulationParams = DEFAULT_PARAMS): Frame[] {
  const committed = (xid: number) => xid < nextXid;
  let nextXid = INSERT_XID + 1;
  let heap: (HeapVersion | null)[] = Array.from({ length: params.rows }, (_, row) => ({
    row,
    value: 0,
    xmin: INSERT_XID,
    xmax: null,
  }));
  let innodbRows: InnodbRow[] = Array.from({ length: params.rows }, (_, row) => ({
    row,
    chain: [{ trxId: INSERT_XID, value: 0 }],
  }));
  // Slot of each row's live version, and free slots kept in descending order (lowest last).
  const liveSlot = Array.from({ length: params.rows }, (_, row) => row);
  let free: number[] = [];
  let longSnapshot: PgSnapshot | null = null;
  let longView: ReadView | null = null;
  const frames: Frame[] = [];

  const horizon = () => longSnapshot?.xmin ?? nextXid;
  const freshSnapshot = (): PgSnapshot => ({ xmin: nextXid, xmax: nextXid, xip: [] });
  const freshView = (): ReadView => ({ upLimitId: nextXid, lowLimitId: nextXid, ids: [] });
  const countDead = () => heap.filter((slot) => slot !== null && slot.xmax !== null).length;

  function pgRead(snapshot: PgSnapshot): ReadResult {
    const versions = heap.filter((slot) => slot !== null && slot.row === 0) as HeapVersion[];
    const visible = versions.find((slot) => pgTupleVisible(slot, snapshot, committed));
    // An index lookup follows the row's chain through every version still in the heap.
    return { value: visible?.value ?? null, versionsRead: versions.length };
  }

  function innodbRead(view: ReadView): ReadResult {
    return innodbConsistentRead(innodbRows[0]?.chain ?? [], view);
  }

  function record(
    tick: number,
    writerXid: number | null,
    vacuum: VacuumRun | null,
    purged: number,
  ) {
    const base = { tick, writerXid, longOpen: longSnapshot !== null, horizon: horizon() };
    if (params.db === "postgresql") {
      const dead = countDead();
      frames.push({
        ...base,
        heap: [...heap],
        pages: pagesFor(heap.length, params.tuplesPerPage),
        liveTuples: params.rows,
        deadTuples: dead,
        vacuum,
        innodbRows: [],
        historyListLength: 0,
        purged: 0,
        longRead: longSnapshot ? pgRead(longSnapshot) : null,
        freshRead: pgRead(freshSnapshot()),
      });
      return;
    }
    // The undo record holding a version was written by the transaction that replaced it.
    const undoTrx = new Set(
      innodbRows.flatMap((row) => row.chain.slice(0, -1).map((version) => version.trxId)),
    );
    frames.push({
      ...base,
      heap: [],
      // Rows are updated in place, so the table keeps its size.
      pages: pagesFor(params.rows, params.tuplesPerPage),
      liveTuples: params.rows,
      deadTuples: 0,
      vacuum: null,
      innodbRows: innodbRows.map((row) => ({ row: row.row, chain: [...row.chain] })),
      historyListLength: undoTrx.size,
      purged,
      longRead: longView ? innodbRead(longView) : null,
      freshRead: innodbRead(freshView()),
    });
  }

  record(0, null, null, 0);
  for (let tick = 1; tick <= params.ticks; tick += 1) {
    if (params.longTransaction?.begin === tick) {
      longSnapshot = freshSnapshot();
      longView = freshView();
    }
    const xid = nextXid;
    for (let row = 0; row < params.rows; row += 1) {
      const at = liveSlot[row] as number;
      const old = heap[at] as HeapVersion;
      heap[at] = { ...old, xmax: xid };
      const version = { row, value: old.value + 1, xmin: xid, xmax: null };
      const slot = free.pop() ?? heap.length;
      heap[slot] = version;
      liveSlot[row] = slot;
      const current = innodbRows[row] as InnodbRow;
      innodbRows[row] = { row, chain: [{ trxId: xid, value: old.value + 1 }, ...current.chain] };
    }
    nextXid += 1;
    if (params.longTransaction?.end === tick) {
      longSnapshot = null;
      longView = null;
    }

    let vacuum: VacuumRun | null = null;
    const dead = countDead();
    const threshold =
      params.autovacuum_vacuum_threshold + params.autovacuum_vacuum_scale_factor * params.rows;
    const autovacuum = tick % params.autovacuum_naptime === 0 && dead > threshold;
    if (autovacuum || params.vacuumTicks.includes(tick)) {
      let removed = 0;
      heap = heap.map((slot, index) => {
        if (slot === null || !pgRemovable(slot, horizon(), committed)) return slot;
        removed += 1;
        free.push(index);
        return null;
      });
      free = free.toSorted((a, b) => b - a);
      vacuum = { removed, deadNotRemovable: dead - removed };
    }

    // Purge runs continuously; it may drop the version replaced by trx T once every open read
    // view sees T.
    const views = longView ? [longView] : [];
    let purged = 0;
    innodbRows = innodbRows.map((row) => {
      let keep = row.chain.length;
      while (
        keep > 1 &&
        innodbPurgeable((row.chain[keep - 2] as RowVersion<number>).trxId, views)
      ) {
        keep -= 1;
      }
      purged += row.chain.length - keep;
      return { row: row.row, chain: row.chain.slice(0, keep) };
    });
    record(tick, xid, vacuum, purged);
  }
  return frames;
}
