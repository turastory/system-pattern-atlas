// Package writeskew runs a check-then-write in a PostgreSQL SERIALIZABLE transaction and
// retries the whole transaction when PostgreSQL rejects it to prevent write skew.
package writeskew

import (
	"context"
	"database/sql"
	"errors"
	"math/rand/v2"
	"time"
)

const (
	// SerializationFailure is the SQLSTATE PostgreSQL SERIALIZABLE (SSI) uses to stop write skew.
	SerializationFailure = "40001"
	// DeadlockDetected may also be worth retrying, per the PostgreSQL docs.
	DeadlockDetected = "40P01"
)

// sqlStater is implemented by pgx v5 (*pgconn.PgError) and lib/pq (*pq.Error, v1.10.6+).
type sqlStater interface{ SQLState() string }

// IsRetryable reports whether err carries SQLSTATE 40001 or 40P01.
func IsRetryable(err error) bool {
	var s sqlStater
	if !errors.As(err, &s) {
		return false
	}
	code := s.SQLState()
	return code == SerializationFailure || code == DeadlockDetected
}

// Retry configures InSerializableTx. Sleep is replaceable for tests.
type Retry struct {
	MaxAttempts int
	Sleep       func(time.Duration)
}

var DefaultRetry = Retry{MaxAttempts: 5, Sleep: time.Sleep}

// InSerializableTx runs fn in a SERIALIZABLE transaction. On a retryable error, from any
// statement or from COMMIT, it rolls back and runs fn again from the start, because the
// decision fn made from its reads is no longer valid.
func InSerializableTx(ctx context.Context, db *sql.DB, r Retry, fn func(*sql.Tx) error) error {
	for attempt := 1; ; attempt++ {
		if attempt > 1 {
			// Jittered backoff so two retrying clients don't collide again.
			r.Sleep(time.Duration(rand.Int64N(int64(20*time.Millisecond) << (attempt - 2))))
		}
		err := runOnce(ctx, db, fn)
		if err == nil || !IsRetryable(err) || attempt >= r.MaxAttempts {
			return err
		}
	}
}

func runOnce(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	// SSI can reject the transaction at COMMIT, so COMMIT is inside the retry.
	return tx.Commit()
}

// GoOffCall takes doctor off call only while at least two doctors are on call.
// It returns false when the doctor has to stay.
func GoOffCall(ctx context.Context, db *sql.DB, doctor string, shiftID int) (bool, error) {
	left := false
	err := InSerializableTx(ctx, db, DefaultRetry, func(tx *sql.Tx) error {
		left = false
		var onCall int
		err := tx.QueryRowContext(ctx,
			"SELECT count(*) FROM doctors WHERE on_call = true AND shift_id = $1", shiftID,
		).Scan(&onCall)
		if err != nil || onCall < 2 {
			return err
		}
		_, err = tx.ExecContext(ctx,
			"UPDATE doctors SET on_call = false WHERE name = $1 AND shift_id = $2", doctor, shiftID)
		left = err == nil
		return err
	})
	return left, err
}
