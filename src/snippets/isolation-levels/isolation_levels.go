// Package isolationlevels runs a transaction at an explicit isolation level with database/sql
// and retries it when PostgreSQL or MySQL (InnoDB) rolled the whole transaction back.
//
// The level names are the same in both products, the guarantees are not:
//   - PostgreSQL: LevelReadUncommitted behaves as Read Committed, LevelRepeatableRead is
//     snapshot isolation, LevelSerializable is SSI. Default Read Committed.
//   - MySQL InnoDB: LevelRepeatableRead reads a snapshot for plain SELECT, but UPDATE, DELETE
//     and locking reads see the latest committed rows; LevelSerializable turns plain SELECT into
//     SELECT ... FOR SHARE inside a transaction. Default Repeatable Read.
package isolationlevels

import (
	"context"
	"database/sql"
	"errors"
	"math/rand/v2"
	"time"
)

// Retryable reports whether err means the database already rolled the transaction back.
type Retryable func(error) bool

// sqlStater is implemented by pgx v5 (*pgconn.PgError) and lib/pq (*pq.Error, v1.10.6+).
type sqlStater interface{ SQLState() string }

// PostgresRetryable matches 40001 serialization_failure and 40P01 deadlock_detected.
func PostgresRetryable(err error) bool {
	var s sqlStater
	if !errors.As(err, &s) {
		return false
	}
	return s.SQLState() == "40001" || s.SQLState() == "40P01"
}

// For MySQL with github.com/go-sql-driver/mysql, match error 1213 (ER_LOCK_DEADLOCK):
//
//	func(err error) bool { var e *mysql.MySQLError; return errors.As(err, &e) && e.Number == 1213 }
//
// A lock wait timeout (1205) rolls back only the statement by default, so it is not retried.

// Options configures RunInTx. Sleep is replaceable for tests.
type Options struct {
	Level       sql.IsolationLevel
	Retryable   Retryable
	MaxAttempts int
	Sleep       func(time.Duration)
}

// RunInTx runs fn in one transaction at opts.Level. When opts.Retryable matches an error from
// any statement or from COMMIT, it runs fn again from the start, because the decisions fn made
// from its earlier reads are no longer valid.
func RunInTx(ctx context.Context, db *sql.DB, opts Options, fn func(*sql.Tx) error) error {
	sleep := opts.Sleep
	if sleep == nil {
		sleep = time.Sleep
	}
	for attempt := 1; ; attempt++ {
		if attempt > 1 {
			// Jittered backoff so two retrying clients don't collide again.
			sleep(time.Duration(rand.Int64N(int64(20*time.Millisecond) << (attempt - 2))))
		}
		err := runOnce(ctx, db, opts.Level, fn)
		if err == nil || opts.Retryable == nil || !opts.Retryable(err) || attempt >= opts.MaxAttempts {
			return err
		}
	}
}

func runOnce(ctx context.Context, db *sql.DB, level sql.IsolationLevel, fn func(*sql.Tx) error) error {
	// The level applies to this transaction only; the session default is left alone.
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: level})
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	// PostgreSQL SERIALIZABLE can reject the transaction at COMMIT, so COMMIT is retried too.
	return tx.Commit()
}
