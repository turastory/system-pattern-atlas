// Package metadatalock runs PostgreSQL schema changes that give up quickly instead of stalling
// the table. Most ALTER TABLE forms need an ACCESS EXCLUSIVE lock; while it waits for an open
// transaction that used the table, every later query on the table waits behind it. lock_timeout
// is 0 (off) by default, so the DDL sets it for its own transaction only (SET LOCAL), fails
// with lock_not_available (SQLSTATE 55P03) after that long, and is tried again.
package metadatalock

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// LockNotAvailable is the SQLSTATE of "canceling statement due to lock timeout".
const LockNotAvailable = "55P03"

// sqlStater is implemented by pgx v5 (*pgconn.PgError) and lib/pq (*pq.Error, v1.10.6+).
type sqlStater interface{ SQLState() string }

// IsLockTimeout reports whether err carries SQLSTATE 55P03.
func IsLockTimeout(err error) bool {
	var s sqlStater
	return errors.As(err, &s) && s.SQLState() == LockNotAvailable
}

// Retry configures AlterWithLockTimeout. Sleep is replaceable for tests.
type Retry struct {
	// LockTimeout is how long each attempt may wait for its lock.
	LockTimeout time.Duration
	MaxAttempts int
	// Backoff is the wait before attempt n (n >= 2), so the transactions in the way can finish.
	Backoff func(attempt int) time.Duration
	Sleep   func(time.Duration)
}

var DefaultRetry = Retry{
	LockTimeout: 2 * time.Second,
	MaxAttempts: 5,
	Backoff:     func(n int) time.Duration { return time.Second << (n - 2) },
	Sleep:       time.Sleep,
}

// AlterWithLockTimeout runs ddl in its own transaction with SET LOCAL lock_timeout, and runs it
// again after 55P03. Each failed attempt held the queue for at most r.LockTimeout. It returns
// the attempt that committed.
func AlterWithLockTimeout(ctx context.Context, db *sql.DB, ddl string, r Retry) (int, error) {
	ms := r.LockTimeout.Milliseconds()
	if ms < 1 {
		return 0, errors.New("lock timeout must be at least 1ms: 0 turns it off")
	}
	for attempt := 1; ; attempt++ {
		if attempt > 1 {
			r.Sleep(r.Backoff(attempt))
		}
		err := attemptDDL(ctx, db, ddl, ms)
		if err == nil {
			return attempt, nil
		}
		if !IsLockTimeout(err) || attempt >= r.MaxAttempts {
			return attempt, err
		}
	}
}

func attemptDDL(ctx context.Context, db *sql.DB, ddl string, ms int64) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// SET LOCAL takes no bind parameters; ms is an integer this function computed.
	if _, err := tx.ExecContext(ctx, fmt.Sprintf("SET LOCAL lock_timeout = %d", ms)); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, ddl); err != nil {
		return err
	}
	return tx.Commit()
}

// Blocker is a session that blocks a waiting one on a lock.
type Blocker struct {
	Waiting  int
	Blocking int
	State    string
	Query    string
}

// Blockers lists, for every session waiting on a lock of the named table, the sessions that
// block it (pg_blocking_pids). A waiting DDL shows the open transaction it waits for; queries
// queued behind the DDL show the DDL.
func Blockers(ctx context.Context, db *sql.DB, table string) ([]Blocker, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT w.pid, b.pid, b.state, b.query
		  FROM pg_locks l
		  JOIN pg_stat_activity w ON w.pid = l.pid
		  CROSS JOIN LATERAL unnest(pg_blocking_pids(w.pid)) AS blocker(pid)
		  JOIN pg_stat_activity b ON b.pid = blocker.pid
		 WHERE l.relation = to_regclass($1) AND NOT l.granted
		 ORDER BY w.pid, b.pid`, table)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Blocker
	for rows.Next() {
		var b Blocker
		if err := rows.Scan(&b.Waiting, &b.Blocking, &b.State, &b.Query); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}
