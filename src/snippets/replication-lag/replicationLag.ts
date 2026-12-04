/**
 * Replication lag per standby, read on a PostgreSQL 17 primary.
 *
 * pg_stat_replication has one row per WAL sender. write_lag, flush_lag and replay_lag are the
 * times between the primary flushing recent WAL and hearing that the standby wrote, flushed and
 * replayed it. When the standby has caught up and no more WAL is generated, the last measured
 * values stay for a short time and then turn NULL. A lag time therefore says how late the last
 * measured WAL was, not whether the standby is behind now; the byte distance between the
 * primary's current WAL position and the standby's replay position says that.
 * https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-PG-STAT-REPLICATION-VIEW
 *
 * research/verify/replication-lag/run-postgres.mjs samples a postgres:17 primary with this file.
 */

/** The part of a node-postgres Client or Pool this file uses. */
export interface Db {
  query(text: string): Promise<{ readonly rows: readonly Record<string, unknown>[] }>;
}

/** Run on the primary. Lags in ms (NULL when not measured), distance in bytes. */
export const LAG_SQL =
  "SELECT application_name, EXTRACT(epoch FROM write_lag) * 1000 AS write_lag_ms, EXTRACT(epoch FROM flush_lag) * 1000 AS flush_lag_ms, EXTRACT(epoch FROM replay_lag) * 1000 AS replay_lag_ms, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_bytes FROM pg_stat_replication ORDER BY application_name";

export interface StandbyLag {
  readonly standby: string;
  readonly writeLagMs: number | null;
  readonly flushLagMs: number | null;
  readonly replayLagMs: number | null;
  /** WAL the primary has written that the standby has not replayed yet. */
  readonly replayBytes: number;
}

const msOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

export async function readLag(primary: Db): Promise<StandbyLag[]> {
  const { rows } = await primary.query(LAG_SQL);
  return rows.map((row) => ({
    standby: String(row.application_name),
    writeLagMs: msOrNull(row.write_lag_ms),
    flushLagMs: msOrNull(row.flush_lag_ms),
    replayLagMs: msOrNull(row.replay_lag_ms),
    replayBytes: Number(row.replay_bytes ?? 0),
  }));
}

/**
 * How far behind the standby is now, in ms. A standby that has replayed every byte is 0 behind,
 * whatever replay_lag still shows. One that is behind with no measured lag yet is reported as
 * unknown (null), which callers treat as too far behind.
 */
export function behindMs(lag: StandbyLag): number | null {
  if (lag.replayBytes <= 0) return 0;
  return lag.replayLagMs;
}

/** Whether reads may go to this standby when they accept at most `maxLagMs` of staleness. */
export function withinLag(lag: StandbyLag, maxLagMs: number): boolean {
  const behind = behindMs(lag);
  return behind !== null && behind <= maxLagMs;
}
