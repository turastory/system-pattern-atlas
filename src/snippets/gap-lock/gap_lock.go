// Package gaplock books a room night once in MySQL (InnoDB) without gap-lock deadlocks and
// lists the InnoDB lock waits in the current schema. Placeholders are MySQL's (?).
//
// Table: room_nights (room INT, night DATE, guest VARCHAR(40), PRIMARY KEY (room, night)).
package gaplock

import (
	"context"
	"database/sql"
)

// BookRoomNight books the night and reports false when someone already has it. The primary key
// decides, so there is no SELECT ... FOR UPDATE first. That check finds no row to lock, so at
// REPEATABLE READ InnoDB locks the gap where the row would go; gap locks don't conflict with each
// other, two requests both pass the check, and each INSERT then waits for the other's gap lock
// (ERROR 1213, deadlock).
//
// INSERT IGNORE turns the duplicate-key error (1062) into a warning and inserts nothing, so
// database/sql can tell the outcome from RowsAffected (0) without the driver's error type. IGNORE
// also downgrades other errors to warnings, even in strict mode: a guest name longer than 40
// characters is cut to fit and inserted, and a NULL guest is stored as an empty string. Validate
// input first, or insert without IGNORE and check the driver's error number 1062.
func BookRoomNight(ctx context.Context, db *sql.DB, room int, night, guest string) (bool, error) {
	res, err := db.ExecContext(ctx,
		"INSERT IGNORE INTO room_nights (room, night, guest) VALUES (?, ?, ?)", room, night, guest)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n == 1, err
}

// LockWait is one waiting InnoDB lock request and the lock in its way.
type LockWait struct {
	WaitingThread, BlockingThread int64
	Table, Index                  string
	// WaitingMode is LOCK_MODE of the request, e.g. "X,GAP,INSERT_INTENTION".
	WaitingMode string
	// BlockingMode is LOCK_MODE of the lock in the way, e.g. "X,GAP" or "X" (next-key).
	BlockingMode string
	// LockData is the index key plus primary key, or "supremum pseudo-record".
	LockData sql.NullString
}

// LockWaits reads performance_schema.data_lock_waits joined to data_locks (MySQL 8.0+).
func LockWaits(ctx context.Context, db *sql.DB) ([]LockWait, error) {
	rows, err := db.QueryContext(ctx, `SELECT r.THREAD_ID, b.THREAD_ID, r.OBJECT_NAME, r.INDEX_NAME,
       r.LOCK_MODE, b.LOCK_MODE, b.LOCK_DATA
  FROM performance_schema.data_lock_waits w
  JOIN performance_schema.data_locks r ON r.ENGINE_LOCK_ID = w.REQUESTING_ENGINE_LOCK_ID
  JOIN performance_schema.data_locks b ON b.ENGINE_LOCK_ID = w.BLOCKING_ENGINE_LOCK_ID
 WHERE r.OBJECT_SCHEMA = DATABASE()
 ORDER BY r.THREAD_ID, b.THREAD_ID`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var waits []LockWait
	for rows.Next() {
		var w LockWait
		if err := rows.Scan(&w.WaitingThread, &w.BlockingThread, &w.Table, &w.Index,
			&w.WaitingMode, &w.BlockingMode, &w.LockData); err != nil {
			return nil, err
		}
		waits = append(waits, w)
	}
	return waits, rows.Err()
}
