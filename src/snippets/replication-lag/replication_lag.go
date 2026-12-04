// Package replicationlag reads replication lag per standby on a PostgreSQL primary. Same logic
// as replicationLag.ts in this folder.
//
// pg_stat_replication reports write_lag, flush_lag and replay_lag: the time between the primary
// flushing recent WAL and hearing that the standby wrote, flushed and replayed it. They turn NULL
// a short time after the standby caught up on an idle primary, and before that they keep the last
// measured value. The byte distance between the primary's current WAL position and the standby's
// replay position says whether the standby is behind now.
// https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-PG-STAT-REPLICATION-VIEW
package replicationlag

import (
	"context"
	"database/sql"
	"time"
)

// LagSQL runs on the primary. Lags in ms (NULL when not measured), distance in bytes.
const LagSQL = "SELECT application_name, EXTRACT(epoch FROM write_lag) * 1000 AS write_lag_ms, EXTRACT(epoch FROM flush_lag) * 1000 AS flush_lag_ms, EXTRACT(epoch FROM replay_lag) * 1000 AS replay_lag_ms, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_bytes FROM pg_stat_replication ORDER BY application_name"

// StandbyLag is one row of LagSQL.
type StandbyLag struct {
	Standby     string
	WriteLag    sql.NullFloat64 // ms
	FlushLag    sql.NullFloat64 // ms
	ReplayLag   sql.NullFloat64 // ms
	ReplayBytes float64
}

// ReadLag runs LagSQL on the primary.
func ReadLag(ctx context.Context, primary *sql.DB) ([]StandbyLag, error) {
	rows, err := primary.QueryContext(ctx, LagSQL)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var lags []StandbyLag
	for rows.Next() {
		var lag StandbyLag
		var bytes sql.NullFloat64
		if err := rows.Scan(&lag.Standby, &lag.WriteLag, &lag.FlushLag, &lag.ReplayLag, &bytes); err != nil {
			return nil, err
		}
		lag.ReplayBytes = bytes.Float64
		lags = append(lags, lag)
	}
	return lags, rows.Err()
}

// Behind says how far behind the standby is now. A standby with nothing left to replay is 0
// behind, whatever replay_lag still shows. ok is false when it is behind and no lag has been
// measured yet; treat that as too far behind.
func Behind(lag StandbyLag) (behind time.Duration, ok bool) {
	if lag.ReplayBytes <= 0 {
		return 0, true
	}
	if !lag.ReplayLag.Valid {
		return 0, false
	}
	return time.Duration(lag.ReplayLag.Float64 * float64(time.Millisecond)), true
}

// WithinLag reports whether reads that accept at most max of staleness may use this standby.
func WithinLag(lag StandbyLag, max time.Duration) bool {
	behind, ok := Behind(lag)
	return ok && behind <= max
}
