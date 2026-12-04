// Package nonrepeatableread charges the price a customer saw in MySQL (InnoDB), not a price
// another transaction changed in between.
//
// At REPEATABLE READ (the InnoDB default) a plain SELECT reads the transaction's snapshot, but
// SELECT ... FOR UPDATE reads the latest committed row and locks it until COMMIT. Checkout
// therefore compares the price from the locking read, never from an earlier plain SELECT in
// the same transaction, which can still show the old value. Placeholders are MySQL's (?).
package nonrepeatableread

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// PriceChangedError reports that the price moved (or the product disappeared) after the
// customer saw it. Found is false when the product no longer exists.
type PriceChangedError struct {
	Shown, Current int64
	Found          bool
}

func (e *PriceChangedError) Error() string {
	if !e.Found {
		return fmt.Sprintf("price changed from %d to no product", e.Shown)
	}
	return fmt.Sprintf("price changed from %d to %d", e.Shown, e.Current)
}

// CheckoutAtShownPrice places an order at shown if that is still the price and returns the
// order id.
func CheckoutAtShownPrice(ctx context.Context, db *sql.DB, productID, shown int64) (int64, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback() // no-op after Commit

	var current int64
	err = tx.QueryRowContext(ctx, "SELECT price FROM products WHERE id = ? FOR UPDATE", productID).Scan(&current)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, &PriceChangedError{Shown: shown}
	}
	if err != nil {
		return 0, err
	}
	if current != shown {
		return 0, &PriceChangedError{Shown: shown, Current: current, Found: true}
	}
	res, err := tx.ExecContext(ctx, "INSERT INTO orders (product_id, price) VALUES (?, ?)", productID, current)
	if err != nil {
		return 0, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	return id, tx.Commit()
}
