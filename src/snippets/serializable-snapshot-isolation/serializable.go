// Package serializable runs PostgreSQL SERIALIZABLE (SSI) transactions: read-write work is
// retried from the start on SQLSTATE 40001, and read-only reports wait for a safe snapshot
// (DEFERRABLE) so they never fail with or cause a serialization failure.
package serializable

import (
	"context"
	"database/sql"
	"errors"
	"math/rand/v2"
	"time"
)

// SerializationFailure is the SQLSTATE SSI uses to roll a transaction back.
const SerializationFailure = "40001"

// sqlStater is implemented by pgx v5 (*pgconn.PgError) and lib/pq (*pq.Error, v1.10.6+).
type sqlStater interface{ SQLState() string }

// IsSerializationFailure reports whether err carries SQLSTATE 40001.
func IsSerializationFailure(err error) bool {
	var s sqlStater
	return errors.As(err, &s) && s.SQLState() == SerializationFailure
}

// Retry configures Run. Sleep is replaceable for tests.
type Retry struct {
	MaxAttempts int
	Sleep       func(time.Duration)
}

var DefaultRetry = Retry{MaxAttempts: 5, Sleep: time.Sleep}

// Run runs fn in a SERIALIZABLE transaction. On 40001, from any statement or from COMMIT, it
// rolls back and runs fn again from the start: fn must redo its reads and decisions.
func Run(ctx context.Context, db *sql.DB, r Retry, fn func(*sql.Tx) error) error {
	for attempt := 1; ; attempt++ {
		if attempt > 1 {
			// Jittered backoff so two retrying clients don't collide again.
			r.Sleep(time.Duration(rand.Int64N(int64(20*time.Millisecond) << (attempt - 2))))
		}
		err := runOnce(ctx, db, &sql.TxOptions{Isolation: sql.LevelSerializable}, nil, fn)
		if err == nil || !IsSerializationFailure(err) || attempt >= r.MaxAttempts {
			return err
		}
	}
}

// deferrable is sent first in a report: database/sql has no option for it, and PostgreSQL
// accepts SET TRANSACTION until the transaction's first query.
const deferrable = "SET TRANSACTION DEFERRABLE"

// Report runs read-only fn as SERIALIZABLE READ ONLY DEFERRABLE. Its first query may wait for
// a safe snapshot; after that it can't get 40001, so there is no retry.
func Report(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	opts := &sql.TxOptions{Isolation: sql.LevelSerializable, ReadOnly: true}
	return runOnce(ctx, db, opts, []string{deferrable}, fn)
}

func runOnce(ctx context.Context, db *sql.DB, opts *sql.TxOptions, first []string, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, opts)
	if err != nil {
		return err
	}
	for _, stmt := range first {
		if _, err := tx.ExecContext(ctx, stmt); err != nil {
			_ = tx.Rollback()
			return err
		}
	}
	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	// SSI can reject the transaction at COMMIT, so COMMIT is inside the retry.
	return tx.Commit()
}
