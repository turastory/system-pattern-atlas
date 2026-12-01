/**
 * MVCC on PostgreSQL and MySQL (InnoDB): which row version a snapshot sees, when an old version
 * can be removed, and a check that finds the transactions keeping old versions alive.
 *
 * - PostgreSQL writes every version into the table (heap) with the inserting and deleting
 *   transaction ids (t_xmin, t_xmax). VACUUM removes a dead version once no snapshot can see it.
 * - InnoDB updates the row in place, stamps it with DB_TRX_ID and keeps the previous version in
 *   the undo log (DB_ROLL_PTR). A consistent read walks back through the undo log until it finds
 *   a version its read view can see; purge discards undo records no read view needs.
 *
 * The simulation of this entry runs these functions.
 */

export type Database = "postgresql" | "mysql";

// ---------------------------------------------------------------- PostgreSQL

/** pg_current_snapshot(): xmin:xmax:xip_list. */
export interface PgSnapshot {
  /** Lowest transaction id still active; everything below it has finished. */
  readonly xmin: number;
  /** One past the highest completed transaction id; it and everything above are invisible. */
  readonly xmax: number;
  /** Transactions in progress when the snapshot was taken. */
  readonly xip: readonly number[];
}

/** A heap tuple header: t_xmin inserted it, t_xmax (null for 0) deleted or updated it. */
export interface HeapTuple {
  readonly xmin: number;
  readonly xmax: number | null;
}

/** Commit status from pg_xact: true when the transaction committed. */
export type IsCommitted = (xid: number) => boolean;

/** True when `xid` had committed before the snapshot was taken. */
export function pgCommittedBefore(xid: number, snapshot: PgSnapshot, committed: IsCommitted) {
  if (xid >= snapshot.xmax) return false;
  if (snapshot.xip.includes(xid)) return false;
  return committed(xid);
}

/**
 * A tuple is visible when its inserter committed before the snapshot and its deleter, if any,
 * did not. Ignores the reading transaction's own changes and subtransactions.
 */
export function pgTupleVisible(tuple: HeapTuple, snapshot: PgSnapshot, committed: IsCommitted) {
  if (!pgCommittedBefore(tuple.xmin, snapshot, committed)) return false;
  return tuple.xmax === null || !pgCommittedBefore(tuple.xmax, snapshot, committed);
}

/**
 * VACUUM can remove a tuple whose deleter committed before `horizon`, the oldest xmin of any
 * running transaction's snapshot (pg_stat_activity.backend_xmin). Every snapshot then sees the
 * deletion, so none can need the tuple.
 */
export function pgRemovable(tuple: HeapTuple, horizon: number, committed: IsCommitted) {
  return tuple.xmax !== null && tuple.xmax < horizon && committed(tuple.xmax);
}

// ---------------------------------------------------------------- InnoDB

/** An InnoDB read view (ReadView in storage/innobase/include/read0types.h). */
export interface ReadView {
  /** m_up_limit_id: every trx id below it is visible. */
  readonly upLimitId: number;
  /** m_low_limit_id: no trx id at or above it is visible. */
  readonly lowLimitId: number;
  /** m_ids: read-write transactions active when the view was created. */
  readonly ids: readonly number[];
  /** m_creator_trx_id: the reading transaction sees its own changes. */
  readonly creatorTrxId?: number;
}

/** ReadView::changes_visible: may this view see the change made by `trxId`? */
export function innodbChangesVisible(trxId: number, view: ReadView) {
  if (trxId < view.upLimitId || trxId === view.creatorTrxId) return true;
  if (trxId >= view.lowLimitId) return false;
  return !view.ids.includes(trxId);
}

/** One version of a row: the clustered index record (newest) or an undo log record. */
export interface RowVersion<T> {
  /** DB_TRX_ID of the transaction that wrote this version. */
  readonly trxId: number;
  readonly value: T;
}

/**
 * A consistent read of one row. `chain` starts with the clustered index record and follows
 * DB_ROLL_PTR into the undo log, newest to oldest. Returns the first visible version and how
 * many versions were read to find it; `value` is null when the row did not exist for the view.
 */
export function innodbConsistentRead<T>(chain: readonly RowVersion<T>[], view: ReadView) {
  for (const [index, version] of chain.entries()) {
    if (innodbChangesVisible(version.trxId, view)) {
      return { value: version.value, versionsRead: index + 1 };
    }
  }
  return { value: null, versionsRead: chain.length };
}

/**
 * Purge may discard the undo record that holds the version replaced by `trxId` once every open
 * read view sees `trxId`: none of them can need the older version any more.
 */
export function innodbPurgeable(trxId: number, openViews: readonly ReadView[]) {
  return openViews.every((view) => innodbChangesVisible(trxId, view));
}

// ---------------------------------------------------------------- Finding the holder

/**
 * One connection that returns rows: node-postgres `(sql) => client.query(sql).then((r) => r.rows)`
 * or mysql2/promise `(sql) => connection.query(sql).then(([rows]) => rows)`.
 */
export interface RowSession {
  query(sql: string): Promise<readonly Record<string, unknown>[]>;
}

/** Transactions that keep old versions alive, oldest first. */
export const OLD_TRANSACTIONS_SQL: Record<Database, string> = {
  // backend_xmin is the snapshot horizon of a session; VACUUM keeps every version it may see.
  postgresql: `SELECT pid AS id, state, EXTRACT(EPOCH FROM now() - xact_start)::int AS age_seconds
FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid() AND xact_start IS NOT NULL
ORDER BY xact_start`,
  // Read-only transactions appear here too once they have a read view.
  mysql: `SELECT trx_mysql_thread_id AS id, trx_state AS state,
  TIMESTAMPDIFF(SECOND, trx_started, NOW()) AS age_seconds
FROM information_schema.INNODB_TRX
ORDER BY trx_started`,
};

/** How many old versions wait for cleanup. */
export const BACKLOG_SQL: Record<Database, string> = {
  // Estimated dead tuples per table, summed (statistics lag a little behind).
  postgresql: "SELECT COALESCE(SUM(n_dead_tup), 0)::bigint AS backlog FROM pg_stat_user_tables",
  // History list length: undo logs of committed transactions not yet purged.
  mysql:
    "SELECT count AS backlog FROM information_schema.INNODB_METRICS WHERE name = 'trx_rseg_history_len'",
};

export interface OldTransaction {
  /** pg_stat_activity.pid or the MySQL connection id (use it with pg_terminate_backend or KILL). */
  readonly id: number;
  readonly state: string;
  readonly ageSeconds: number;
}

export interface MvccReport {
  readonly backlog: number;
  readonly oldTransactions: readonly OldTransaction[];
}

/** Transactions open for at least `minAgeSeconds`, and the cleanup backlog they cause. */
export async function checkMvcc(
  session: RowSession,
  db: Database,
  { minAgeSeconds = 60 }: { readonly minAgeSeconds?: number } = {},
): Promise<MvccReport> {
  const [backlogRow] = await session.query(BACKLOG_SQL[db]);
  const rows = await session.query(OLD_TRANSACTIONS_SQL[db]);
  return {
    backlog: Number(backlogRow?.backlog ?? 0),
    oldTransactions: rows
      .map((row) => ({
        id: Number(row.id),
        state: String(row.state),
        ageSeconds: Number(row.age_seconds),
      }))
      .filter((transaction) => transaction.ageSeconds >= minAgeSeconds),
  };
}
