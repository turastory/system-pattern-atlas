// Package readreplica splits reads and writes over PostgreSQL streaming replicas, skipping
// replicas that lag. Same logic as readReplica.ts in this folder.
//
// Writes go to the primary. Reads that accept some staleness go round robin to the replicas whose
// replay lag is within MaxLag. Lag comes from the primary's pg_stat_replication; a replica missing
// from that view gets no reads. With no replica left, reads go to the primary.
// https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-PG-STAT-REPLICATION-VIEW
package readreplica

import (
	"context"
	"database/sql"
	"math"
	"sync"
	"time"
)

// LagSQL runs on the primary. One row per connected standby.
const LagSQL = "SELECT application_name, EXTRACT(epoch FROM replay_lag) * 1000 AS replay_lag_ms, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_bytes FROM pg_stat_replication"

// Replica is a standby and its application_name on the primary (its cluster_name by default).
type Replica struct {
	Name string
	DB   *sql.DB
}

// Router picks the server for each query. Call Refresh on a timer, not per query.
type Router struct {
	Primary  *sql.DB
	Replicas []Replica
	MaxLag   time.Duration

	mu   sync.Mutex
	lags map[string]time.Duration
	next int
}

// Refresh reads replay lag per standby from the primary.
func (r *Router) Refresh(ctx context.Context) error {
	rows, err := r.Primary.QueryContext(ctx, LagSQL)
	if err != nil {
		return err
	}
	defer rows.Close()
	lags := map[string]time.Duration{}
	for rows.Next() {
		var name string
		var lagMs, bytes sql.NullFloat64
		if err := rows.Scan(&name, &lagMs, &bytes); err != nil {
			return err
		}
		lags[name] = lagOf(lagMs, bytes)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	r.SetLags(lags)
	return nil
}

// lagOf counts a standby with no WAL left to replay as 0 behind (replay_lag turns NULL on an idle
// primary), and one that is behind with no measured lag yet as infinitely behind.
func lagOf(lagMs, bytes sql.NullFloat64) time.Duration {
	if bytes.Float64 <= 0 {
		return 0
	}
	if !lagMs.Valid {
		return time.Duration(math.MaxInt64)
	}
	return time.Duration(lagMs.Float64 * float64(time.Millisecond))
}

// SetLags replaces the lags per standby name.
func (r *Router) SetLags(lags map[string]time.Duration) {
	r.mu.Lock()
	r.lags = lags
	r.mu.Unlock()
}

// Eligible returns the names of the replicas that may serve reads now.
func (r *Router) Eligible() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	var names []string
	for _, replica := range r.Replicas {
		if lag, ok := r.lags[replica.Name]; ok && lag <= r.MaxLag {
			names = append(names, replica.Name)
		}
	}
	return names
}

// ForRead returns the server for a read that tolerates MaxLag of staleness, and its name.
func (r *Router) ForRead() (*sql.DB, string) {
	ready := r.Eligible()
	if len(ready) == 0 {
		return r.Primary, "primary"
	}
	r.mu.Lock()
	name := ready[r.next%len(ready)]
	r.next++
	r.mu.Unlock()
	for _, replica := range r.Replicas {
		if replica.Name == name {
			return replica.DB, name
		}
	}
	return r.Primary, "primary"
}

// ForWrite returns the primary.
func (r *Router) ForWrite() *sql.DB {
	return r.Primary
}
