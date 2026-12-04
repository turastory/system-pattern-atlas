// Package readskew reads related rows from one snapshot, so a transfer committed between two
// reads can't make them disagree (read skew).
package readskew

import (
	"context"
	"database/sql"
	"fmt"
)

// SnapshotOptions starts a read-only REPEATABLE READ transaction. On PostgreSQL every statement
// in it reads the snapshot taken at the first query; on MySQL InnoDB, the snapshot taken at
// the first plain read. Read-only transactions at this level never get serialization failures
// on PostgreSQL, so no retry is needed.
var SnapshotOptions = &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true}

// ReadBalances reads one query per account, all from the same snapshot. Placeholders are
// PostgreSQL's ($1); use ? for MySQL.
func ReadBalances(ctx context.Context, db *sql.DB, ids []string) (map[string]int64, error) {
	tx, err := db.BeginTx(ctx, SnapshotOptions)
	if err != nil {
		return nil, err
	}
	// Rollback after Commit is a no-op that returns sql.ErrTxDone.
	defer func() { _ = tx.Rollback() }()

	balances := make(map[string]int64, len(ids))
	for _, id := range ids {
		var balance int64
		err := tx.QueryRowContext(ctx, "SELECT balance FROM accounts WHERE id = $1", id).Scan(&balance)
		if err != nil {
			return nil, fmt.Errorf("account %s: %w", id, err)
		}
		balances[id] = balance
	}
	return balances, tx.Commit()
}
