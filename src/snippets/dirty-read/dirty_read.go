// Package dirtyread reads only committed data from MySQL (InnoDB) with database/sql, whatever
// isolation level the pooled connection carries.
//
// At READ UNCOMMITTED InnoDB runs SELECT without locks and can return a row another transaction
// changed but has not committed. The level can be set per session or globally, so a single
// read that must not see such rows asks for READ COMMITTED itself. Placeholders are MySQL's (?).
package dirtyread

import (
	"context"
	"database/sql"
	"errors"
)

// ReadCommittedStock reads one product's stock in a read-only READ COMMITTED transaction. With
// github.com/go-sql-driver/mysql, BeginTx sends SET TRANSACTION ISOLATION LEVEL READ COMMITTED
// (the next transaction only) and START TRANSACTION READ ONLY. found is false when the product
// does not exist.
func ReadCommittedStock(ctx context.Context, db *sql.DB, productID int64) (stock int64, found bool, err error) {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted, ReadOnly: true})
	if err != nil {
		return 0, false, err
	}
	defer tx.Rollback() // no-op after Commit

	err = tx.QueryRowContext(ctx, "SELECT stock FROM products WHERE id = ?", productID).Scan(&stock)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, false, tx.Commit()
	}
	if err != nil {
		return 0, false, err
	}
	return stock, true, tx.Commit()
}
