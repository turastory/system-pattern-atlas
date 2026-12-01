// Package deadlock moves money between two PostgreSQL rows without deadlocking against a
// transfer in the other direction, and runs the whole transaction again when PostgreSQL still
// aborts it with deadlock_detected (SQLSTATE 40P01). Placeholders are PostgreSQL's ($1).
//
// Table: accounts (id INT PRIMARY KEY, balance INT NOT NULL).
package deadlock

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math/rand/v2"
	"slices"
	"time"
)

// DeadlockDetected is the SQLSTATE PostgreSQL returns to the transaction it aborts.
const DeadlockDetected = "40P01"

// sqlStater is implemented by pgx v5 (*pgconn.PgError) and lib/pq (*pq.Error, v1.10.6+).
type sqlStater interface{ SQLState() string }

// IsDeadlock reports whether err carries SQLSTATE 40P01.
func IsDeadlock(err error) bool {
	var s sqlStater
	return errors.As(err, &s) && s.SQLState() == DeadlockDetected
}

// Retry configures InTxWithRetry. Sleep is replaceable for tests.
type Retry struct {
	MaxAttempts int
	Sleep       func(time.Duration)
}

var DefaultRetry = Retry{MaxAttempts: 5, Sleep: time.Sleep}

// InTxWithRetry runs fn in a transaction. When a statement fails with 40P01 the transaction is
// already aborted (PostgreSQL rejects further statements with 25P02 until ROLLBACK), so it rolls
// back and runs fn again from the start, after a jittered wait.
func InTxWithRetry(ctx context.Context, db *sql.DB, r Retry, fn func(*sql.Tx) error) error {
	for attempt := 1; ; attempt++ {
		if attempt > 1 {
			r.Sleep(time.Duration(rand.Int64N(int64(20*time.Millisecond) << (attempt - 2))))
		}
		err := runOnce(ctx, db, fn)
		if err == nil || !IsDeadlock(err) || attempt >= r.MaxAttempts {
			return err
		}
	}
}

func runOnce(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

// ErrInsufficientFunds is returned when the source account can't cover the amount.
var ErrInsufficientFunds = errors.New("insufficient funds")

// Transfer moves amount from one account to another. It locks both rows in ascending id order
// before changing either, so opposite transfers queue on the lower id instead of each holding
// one row and waiting for the other. The retry covers deadlocks with other code paths.
func Transfer(ctx context.Context, db *sql.DB, from, to, amount int64) error {
	return InTxWithRetry(ctx, db, DefaultRetry, func(tx *sql.Tx) error {
		ids := []int64{from, to}
		slices.Sort(ids)
		balance := map[int64]int64{}
		for _, id := range ids {
			var b int64
			err := tx.QueryRowContext(ctx, "SELECT balance FROM accounts WHERE id = $1 FOR UPDATE", id).Scan(&b)
			if err != nil {
				return fmt.Errorf("lock account %d: %w", id, err)
			}
			balance[id] = b
		}
		if balance[from] < amount {
			return ErrInsufficientFunds
		}
		if _, err := tx.ExecContext(ctx, "UPDATE accounts SET balance = balance - $2 WHERE id = $1", from, amount); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, "UPDATE accounts SET balance = balance + $2 WHERE id = $1", to, amount)
		return err
	})
}
