// Package extraneousfetching asks the database for exactly what an operation needs: the columns
// it shows, the rows it filters to, and the sum it reports, instead of fetching whole tables and
// filtering, projecting or summing in Go.
package extraneousfetching

import (
	"context"
	"database/sql"
)

// ProductName is the part of a product a category page shows.
type ProductName struct {
	ID   int64
	Name string
}

// ProductNames returns the products of one category. The WHERE clause filters in the database and
// the column list leaves out the columns the page does not show.
func ProductNames(ctx context.Context, db *sql.DB, category int64) ([]ProductName, error) {
	rows, err := db.QueryContext(ctx, "SELECT id, name FROM products WHERE category = $1", category)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ProductName
	for rows.Next() {
		var p ProductName
		if err := rows.Scan(&p.ID, &p.Name); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// TotalDue returns the sum of every order total, computed by the database. COALESCE turns the
// NULL that SUM returns for no rows into 0.
func TotalDue(ctx context.Context, db *sql.DB) (int64, error) {
	var total int64
	err := db.QueryRowContext(ctx, "SELECT COALESCE(SUM(total_due_cents), 0) FROM orders").Scan(&total)
	return total, err
}
