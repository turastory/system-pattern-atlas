// Package phantomread keeps range queries on an orders table consistent in MySQL (InnoDB).
//
// At REPEATABLE READ (the InnoDB default) plain SELECTs in one transaction share the snapshot
// of the first one, so a re-run range query does not see rows committed since. Locking reads
// and UPDATE/DELETE work on the latest rows instead: an UPDATE with the same WHERE as an
// earlier SELECT can change rows that SELECT never returned. Placeholders are MySQL's (?).
package phantomread

import (
	"context"
	"database/sql"
	"strings"
)

// DailyReport counts and sums one day's orders and lists the largest, all from one snapshot,
// so an order committed between the queries can't appear in one result and not the other.
func DailyReport(ctx context.Context, db *sql.DB, from, to string) (count, total int64, largest []int64, err error) {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return 0, 0, nil, err
	}
	defer tx.Rollback() // no-op after Commit

	err = tx.QueryRowContext(ctx,
		"SELECT COUNT(*), COALESCE(SUM(amount), 0) FROM orders WHERE created_at >= ? AND created_at < ?",
		from, to).Scan(&count, &total)
	if err != nil {
		return 0, 0, nil, err
	}
	rows, err := tx.QueryContext(ctx,
		"SELECT id FROM orders WHERE created_at >= ? AND created_at < ? ORDER BY amount DESC LIMIT 3",
		from, to)
	if err != nil {
		return 0, 0, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return 0, 0, nil, err
		}
		largest = append(largest, id)
	}
	if err := rows.Err(); err != nil {
		return 0, 0, nil, err
	}
	return count, total, largest, tx.Commit()
}

// SettleDay sums the day's unsettled orders and marks exactly those rows settled. The UPDATE
// names the ids it read instead of repeating the range condition, which would also settle an
// order committed after the read. At REPEATABLE READ the FOR UPDATE also takes next-key locks
// on the scanned index range, so inserts into that day wait until COMMIT: keep it short.
func SettleDay(ctx context.Context, db *sql.DB, from, to string) (ids []int64, total int64, err error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback()

	rows, err := tx.QueryContext(ctx,
		"SELECT id, amount FROM orders WHERE created_at >= ? AND created_at < ? AND NOT settled ORDER BY id FOR UPDATE",
		from, to)
	if err != nil {
		return nil, 0, err
	}
	for rows.Next() {
		var id, amount int64
		if err := rows.Scan(&id, &amount); err != nil {
			rows.Close()
			return nil, 0, err
		}
		ids, total = append(ids, id), total+amount
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if len(ids) > 0 {
		args := make([]any, len(ids))
		for i, id := range ids {
			args[i] = id
		}
		in := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",")
		if _, err := tx.ExecContext(ctx, "UPDATE orders SET settled = true WHERE id IN ("+in+")", args...); err != nil {
			return nil, 0, err
		}
	}
	return ids, total, tx.Commit()
}
