/**
 * MySQL semisynchronous replication on the source, as a model and as a status check.
 *
 * `commit` is the wait rule from the MySQL 8.4 manual: the source waits until
 * rpl_semi_sync_source_wait_for_replica_count replicas have acknowledged receipt of the
 * transaction (written to their relay log and flushed). If that doesn't happen within
 * rpl_semi_sync_source_timeout, the commit returns anyway and the source falls back to
 * asynchronous replication until a semisynchronous replica catches up.
 * https://dev.mysql.com/doc/refman/8.4/en/replication-semisync.html
 * https://dev.mysql.com/doc/refman/8.4/en/replication-options-source.html
 *
 * `readSemiSync` reads the status variables that say whether that fallback has happened.
 * https://dev.mysql.com/doc/refman/8.4/en/replication-semisync-monitoring.html
 */

export type WaitPoint = "AFTER_SYNC" | "AFTER_COMMIT";

export interface SemiSyncSettings {
  /** rpl_semi_sync_source_wait_for_replica_count (default 1). */
  readonly waitForReplicaCount: number;
  /** rpl_semi_sync_source_timeout in ms (default 10000). */
  readonly timeoutMs: number;
  /** rpl_semi_sync_source_wait_point (default AFTER_SYNC). */
  readonly waitPoint: WaitPoint;
}

export const MYSQL_DEFAULTS: SemiSyncSettings = {
  waitForReplicaCount: 1,
  timeoutMs: 10_000,
  waitPoint: "AFTER_SYNC",
};

export interface CommitResult {
  /** When the commit returns to the client, in ms after the source synced its binary log. */
  readonly returnedAfterMs: number;
  /** Whether enough replicas acknowledged it before it returned. */
  readonly acknowledged: boolean;
  /** When other sessions on the source can see it: after the engine commit. */
  readonly visibleAfterMs: number;
  /** Rpl_semi_sync_source_status after this commit. */
  readonly operationalAfter: boolean;
}

/**
 * One commit on the source. `operational` is Rpl_semi_sync_source_status before it; `ackDelaysMs`
 * has one entry per semisynchronous replica: ms until it acknowledges, or null if it never does
 * (stopped, paused, cut off). While the source is asynchronous the commit doesn't wait, and a
 * replica that acknowledges again counts as caught up, so semisync resumes. This is a
 * simplification: the manual says only that semisync resumes when a semisynchronous replica
 * catches up, without saying how it decides; this model takes one reply as enough.
 */
export function commit(
  settings: SemiSyncSettings,
  operational: boolean,
  ackDelaysMs: readonly (number | null)[],
): CommitResult {
  const acks = ackDelaysMs.filter((delay): delay is number => delay !== null).sort((a, b) => a - b);
  if (!operational) {
    return {
      returnedAfterMs: 0,
      acknowledged: false,
      visibleAfterMs: 0,
      operationalAfter: acks.length > 0,
    };
  }
  const needed = acks[settings.waitForReplicaCount - 1];
  const acknowledged = needed !== undefined && needed <= settings.timeoutMs;
  const returnedAfterMs = acknowledged ? needed : settings.timeoutMs;
  return {
    returnedAfterMs,
    acknowledged,
    // AFTER_COMMIT commits to the storage engine before it waits; AFTER_SYNC after.
    visibleAfterMs: settings.waitPoint === "AFTER_COMMIT" ? 0 : returnedAfterMs,
    operationalAfter: acknowledged,
  };
}

/** The semisync status variables on the source. */
export interface SemiSyncStatus {
  /** Rpl_semi_sync_source_status: OFF when disabled or after a timeout fell back to async. */
  readonly operational: boolean;
  /** Rpl_semi_sync_source_clients: connected semisynchronous replicas. */
  readonly clients: number;
  /** Rpl_semi_sync_source_yes_tx: commits a replica acknowledged. */
  readonly yesTx: number;
  /** Rpl_semi_sync_source_no_tx: commits no replica acknowledged in time. */
  readonly noTx: number;
}

export const STATUS_SQL = "SHOW GLOBAL STATUS LIKE 'Rpl_semi_sync_source_%'";

export interface Db {
  query(sql: string): Promise<readonly { Variable_name: string; Value: string }[]>;
}

export async function readSemiSync(source: Db): Promise<SemiSyncStatus> {
  const values = new Map(
    (await source.query(STATUS_SQL)).map((row) => [row.Variable_name, row.Value]),
  );
  const count = (name: string) => Number(values.get(name) ?? 0);
  return {
    operational: values.get("Rpl_semi_sync_source_status") === "ON",
    clients: count("Rpl_semi_sync_source_clients"),
    yesTx: count("Rpl_semi_sync_source_yes_tx"),
    noTx: count("Rpl_semi_sync_source_no_tx"),
  };
}

/**
 * Commits between two reads that returned without an acknowledgement. Each of them can be lost
 * if the source dies before a replica receives it; alert on any.
 */
export function unacknowledgedSince(before: SemiSyncStatus, after: SemiSyncStatus): number {
  return Math.max(0, after.noTx - before.noTx);
}
