// Package snapshotisolation runs work in a PostgreSQL REPEATABLE READ (snapshot isolation)
// transaction with database/sql: read-only reports see one snapshot, and read-modify-write
// transactions are retried when first-updater-wins rolls them back.
//
// MySQL InnoDB REPEATABLE READ gives plain SELECT a snapshot, but UPDATE and DELETE act on the
// latest committed rows and never reject a concurrent update as a write conflict, so use it
// only for ReadReport.
package snapshotisolation

import (
	"context"
	"database/sql"
	"errors"
	"math/rand/v2"
	"time"
)

// sqlStater is implemented by pgx v5 (*pgconn.PgError) and lib/pq (*pq.Error, v1.10.6+).
type sqlStater interface{ SQLState() string }

// IsWriteConflict reports PostgreSQL's "could not serialize access due to concurrent update"
// (SQLSTATE 40001): a row this transaction updated or locked was changed by a transaction
// that committed after its snapshot was taken.
func IsWriteConflict(err error) bool {
	var s sqlStater
	return errors.As(err, &s) && s.SQLState() == "40001"
}

// ReadReport runs read-only fn in one snapshot so all its queries agree with each other.
func ReadReport(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

// Retry configures Update. Sleep is replaceable for tests.
type Retry struct {
	MaxAttempts int
	Sleep       func(time.Duration)
}

var DefaultRetry = Retry{MaxAttempts: 5, Sleep: time.Sleep}

// Update runs fn in a REPEATABLE READ transaction. On a write conflict it runs fn again from
// the start, on a new snapshot that includes the transaction that won.
func Update(ctx context.Context, db *sql.DB, r Retry, fn func(*sql.Tx) error) error {
	for attempt := 1; ; attempt++ {
		if attempt > 1 {
			// Jittered backoff so two retrying clients don't collide again.
			r.Sleep(time.Duration(rand.Int64N(int64(20*time.Millisecond) << (attempt - 2))))
		}
		err := updateOnce(ctx, db, fn)
		if err == nil || !IsWriteConflict(err) || attempt >= r.MaxAttempts {
			return err
		}
	}
}

func updateOnce(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}
