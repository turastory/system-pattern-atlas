// Package expandcontract backfills a new column in batches during an expand and contract change,
// with database/sql.
//
// Run it after the last instance that writes only the old column is gone; rows that instance
// changes after the backfill passed them would stay stale. Each batch is one statement in its own
// transaction, so its row locks are held only for that batch, and Pause leaves room for the
// application's writes between batches.
package expandcontract

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

// Execer is the part of *sql.DB the backfill uses.
type Execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// Backfill copies users.name into users.full_name, skipping rows already equal.
const Backfill = "UPDATE users SET full_name = name WHERE id BETWEEN $1 AND $2 AND full_name IS DISTINCT FROM name"

// Options sets the batch size and the pause between batches.
type Options struct {
	BatchSize int64
	Pause     time.Duration
}

// Stats says what a backfill did.
type Stats struct {
	Batches      int
	RowsAffected int64
	Longest      time.Duration
}

// Run backfills ids from minID to maxID inclusive, BatchSize ids at a time, and stops at the
// first error or when ctx is done.
func Run(ctx context.Context, db Execer, minID, maxID int64, opt Options) (Stats, error) {
	if opt.BatchSize < 1 {
		return Stats{}, fmt.Errorf("batch size must be positive, got %d", opt.BatchSize)
	}
	var stats Stats
	for from := minID; from <= maxID; from += opt.BatchSize {
		to := min(maxID, from+opt.BatchSize-1)
		start := time.Now()
		res, err := db.ExecContext(ctx, Backfill, from, to)
		if err != nil {
			return stats, fmt.Errorf("batch %d-%d: %w", from, to, err)
		}
		n, err := res.RowsAffected()
		if err != nil {
			return stats, err
		}
		stats.Batches++
		stats.RowsAffected += n
		stats.Longest = max(stats.Longest, time.Since(start))
		if opt.Pause > 0 && to < maxID {
			select {
			case <-ctx.Done():
				return stats, ctx.Err()
			case <-time.After(opt.Pause):
			}
		}
	}
	return stats, nil
}
