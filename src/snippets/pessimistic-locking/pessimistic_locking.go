// Package pessimisticlocking locks PostgreSQL rows before reading what it will change
// (SELECT ... FOR UPDATE), with a bounded wait, NOWAIT, or SKIP LOCKED for a job queue.
// Placeholders are PostgreSQL's ($1).
package pessimisticlocking

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// LockNotAvailable is the SQLSTATE for NOWAIT on a locked row and for an expired lock_timeout.
const LockNotAvailable = "55P03"

// sqlStater is implemented by pgx v5 (*pgconn.PgError) and lib/pq (*pq.Error, v1.10.6+).
type sqlStater interface{ SQLState() string }

func hasSQLState(err error, code string) bool {
	var s sqlStater
	return errors.As(err, &s) && s.SQLState() == code
}

// ErrBusy means another transaction held the row longer than the caller was willing to wait.
var ErrBusy = errors.New("pessimisticlocking: row is locked by another transaction")

// ErrTaken means the seat already belongs to someone else.
var ErrTaken = errors.New("pessimisticlocking: seat already reserved")

// Wait says how long ReserveSeat waits for a row lock. Zero means NOWAIT: fail at once.
type Wait time.Duration

// ReserveSeat locks the seat row, checks that it is free, and assigns it, all in one
// transaction. A second caller for the same seat waits (up to wait) and then sees the first
// caller's reservation instead of reserving the seat twice.
func ReserveSeat(ctx context.Context, db *sql.DB, seatID int64, userID string, wait Wait) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback() // no-op after Commit

	lock := "SELECT reserved_by FROM seats WHERE id = $1 FOR UPDATE NOWAIT"
	if wait > 0 {
		// SET LOCAL lasts until the end of this transaction only.
		ms := time.Duration(wait).Milliseconds()
		if _, err := tx.ExecContext(ctx, fmt.Sprintf("SET LOCAL lock_timeout = '%dms'", ms)); err != nil {
			return err
		}
		lock = "SELECT reserved_by FROM seats WHERE id = $1 FOR UPDATE"
	}
	var reservedBy sql.NullString
	if err := tx.QueryRowContext(ctx, lock, seatID).Scan(&reservedBy); err != nil {
		if hasSQLState(err, LockNotAvailable) {
			return ErrBusy
		}
		return err
	}
	if reservedBy.Valid {
		return ErrTaken
	}
	if _, err := tx.ExecContext(ctx, "UPDATE seats SET reserved_by = $2 WHERE id = $1", seatID, userID); err != nil {
		return err
	}
	return tx.Commit()
}

// Job is one row of the jobs table.
type Job struct {
	ID      int64
	Payload []byte
}

// ClaimNextJob takes the oldest queued job that no other worker holds (FOR UPDATE SKIP
// LOCKED), runs handle and marks the job done in the same transaction. If handle fails, the
// rollback releases the row and the job is queued again. It returns false when no free job is
// left. The row stays locked while handle runs, so handle should be short.
func ClaimNextJob(ctx context.Context, db *sql.DB, handle func(context.Context, Job) error) (bool, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()

	var job Job
	err = tx.QueryRowContext(ctx, `SELECT id, payload FROM jobs
		WHERE status = 'queued'
		ORDER BY id
		LIMIT 1
		FOR UPDATE SKIP LOCKED`).Scan(&job.ID, &job.Payload)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err := handle(ctx, job); err != nil {
		return false, err
	}
	if _, err := tx.ExecContext(ctx, "UPDATE jobs SET status = 'done' WHERE id = $1", job.ID); err != nil {
		return false, err
	}
	return true, tx.Commit()
}
