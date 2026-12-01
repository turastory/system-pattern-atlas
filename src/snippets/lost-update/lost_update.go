// Package lostupdate changes a counter in MySQL (InnoDB) without losing a concurrent update.
//
// InnoDB REPEATABLE READ (the default) does not detect lost updates: two transactions that
// SELECT the same value and each UPDATE with value+1 both commit and one increment is gone.
// Each function below replaces that read-modify-write. Placeholders are MySQL's (?).
package lostupdate

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// AddAtomically lets InnoDB compute the new value from the row it is updating. A second
// UPDATE waits for the first one's row lock and then adds to the committed value.
// delta must not be 0: MySQL reports changed rows, so a no-op update would look like a miss.
func AddAtomically(ctx context.Context, db *sql.DB, id, delta int64) error {
	res, err := db.ExecContext(ctx, "UPDATE counters SET value = value + ? WHERE id = ?", delta, id)
	if err != nil {
		return err
	}
	return expectOneRow(res, id)
}

// UpdateLocked reads the row with SELECT ... FOR UPDATE, which in InnoDB reads the latest
// committed value and holds an exclusive lock until COMMIT, so a second caller waits and then
// sees the first caller's result.
func UpdateLocked(ctx context.Context, db *sql.DB, id int64, change func(int64) int64) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback() // no-op after Commit

	var value int64
	err = tx.QueryRowContext(ctx, "SELECT value FROM counters WHERE id = ? FOR UPDATE", id).Scan(&value)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "UPDATE counters SET value = ? WHERE id = ?", change(value), id); err != nil {
		return err
	}
	return tx.Commit()
}

// ErrVersionConflict means every attempt found that someone else had changed the row.
var ErrVersionConflict = errors.New("lostupdate: row kept changing")

// UpdateWithVersion writes only if the version column still has the value read
// (compare-and-set). Zero affected rows means another writer committed first: read again,
// recompute, try again. No lock is held between the read and the write.
func UpdateWithVersion(ctx context.Context, db *sql.DB, id int64, change func(int64) int64, maxAttempts int) error {
	for attempt := 0; attempt < maxAttempts; attempt++ {
		var value, version int64
		err := db.QueryRowContext(ctx, "SELECT value, version FROM counters WHERE id = ?", id).Scan(&value, &version)
		if err != nil {
			return err
		}
		res, err := db.ExecContext(ctx,
			"UPDATE counters SET value = ?, version = version + 1 WHERE id = ? AND version = ?",
			change(value), id, version)
		if err != nil {
			return err
		}
		// The version always changes, so 0 rows means "not matched", even with MySQL's
		// default of counting changed rather than matched rows.
		if n, err := res.RowsAffected(); err != nil || n == 1 {
			return err
		}
	}
	return ErrVersionConflict
}

func expectOneRow(res sql.Result, id int64) error {
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return fmt.Errorf("lostupdate: counter %d not found", id)
	}
	return nil
}
