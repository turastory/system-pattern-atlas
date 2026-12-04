/**
 * Read/write splitting over PostgreSQL 17 streaming replicas, skipping replicas that lag.
 *
 * Writes, and reads that must see them, go to the primary. Other reads go round robin to the
 * replicas whose replay lag is within `maxLagMs`. The router refreshes lag from the primary's
 * pg_stat_replication; a replica missing from that view (stopped, disconnected) gets no reads.
 * When no replica qualifies, reads go to the primary, which then carries the whole read load.
 *
 * replay_lag is the time between the primary flushing recent WAL and hearing that the standby
 * replayed it; it turns NULL a short time after the standby has caught up on an idle primary, so
 * a standby with no WAL left to replay counts as 0 behind.
 * https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-PG-STAT-REPLICATION-VIEW
 *
 * research/verify/read-replica/run.mjs runs this file against postgres:17.
 */

/** The part of a node-postgres Client or Pool this file uses. */
export interface Db {
  query(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: readonly Record<string, unknown>[] }>;
}

/** Run on the primary. One row per connected standby. */
export const LAG_SQL =
  "SELECT application_name, EXTRACT(epoch FROM replay_lag) * 1000 AS replay_lag_ms, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_bytes FROM pg_stat_replication";

/** Replay lag in ms per standby application_name; absent when the standby is not connected. */
export type Lags = ReadonlyMap<string, number>;

export async function readLags(primary: Db): Promise<Lags> {
  const { rows } = await primary.query(LAG_SQL);
  return new Map(
    rows.map((row) => {
      const caughtUp = Number(row.replay_bytes ?? 0) <= 0;
      const lag = row.replay_lag_ms === null ? null : Number(row.replay_lag_ms);
      return [String(row.application_name), caughtUp ? 0 : (lag ?? Number.POSITIVE_INFINITY)];
    }),
  );
}

export interface Replica {
  /** The standby's application_name on the primary (its cluster_name by default). */
  readonly name: string;
  readonly db: Db;
}

export interface Target {
  readonly name: string;
  readonly db: Db;
}

export class ReadRouter {
  private readonly primary: Db;
  private readonly replicas: readonly Replica[];
  private readonly maxLagMs: number;
  private lags: Lags = new Map();
  private next = 0;

  constructor(primary: Db, replicas: readonly Replica[], maxLagMs: number) {
    this.primary = primary;
    this.replicas = replicas;
    this.maxLagMs = maxLagMs;
  }

  /** Call on a timer (every second or so), not per query. */
  async refresh(): Promise<Lags> {
    this.lags = await readLags(this.primary);
    return this.lags;
  }

  /** Replicas that may serve reads now. */
  eligible(): readonly Replica[] {
    return this.replicas.filter((replica) => {
      const lag = this.lags.get(replica.name);
      return lag !== undefined && lag <= this.maxLagMs;
    });
  }

  /** Where a read that tolerates `maxLagMs` of staleness goes. */
  forRead(): Target {
    const ready = this.eligible();
    if (ready.length === 0) return { name: "primary", db: this.primary };
    const replica = ready[this.next++ % ready.length]!;
    return { name: replica.name, db: replica.db };
  }

  /** Writes always go to the primary. */
  forWrite(): Target {
    return { name: "primary", db: this.primary };
  }
}
