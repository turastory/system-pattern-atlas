package extraneousfetching

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"io"
	"reflect"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

const (
	products    = 1000
	categories  = 10
	description = 1000
	orders      = 5000
)

// fakeDB answers the queries of this file from memory and counts the bytes of every value it
// returns, the volume a database would send to the application.
type fakeDB struct{ bytes atomic.Int64 }

func (d *fakeDB) Open(string) (driver.Conn, error) { return &fakeConn{d}, nil }

type fakeConn struct{ db *fakeDB }

func (c *fakeConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *fakeConn) Close() error                        { return nil }
func (c *fakeConn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

func product(id int64) []driver.Value {
	return []driver.Value{id, id % categories, fmt.Sprintf("product %d", id), id * 37 % 100000, "2026-01-01", strings.Repeat("x", description)}
}

func total(id int64) int64 { return 100 + id*7919%50000 }

func (c *fakeConn) QueryContext(_ context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	var cols []string
	var data [][]driver.Value
	switch query {
	case "SELECT * FROM products":
		cols = []string{"id", "category", "name", "price_cents", "sell_start", "description"}
		for id := int64(1); id <= products; id++ {
			data = append(data, product(id))
		}
	case "SELECT id, name FROM products WHERE category = $1":
		cols = []string{"id", "name"}
		for id := int64(1); id <= products; id++ {
			if p := product(id); p[1] == args[0].Value {
				data = append(data, []driver.Value{p[0], p[2]})
			}
		}
	case "SELECT total_due_cents FROM orders":
		cols = []string{"total_due_cents"}
		for id := int64(1); id <= orders; id++ {
			data = append(data, []driver.Value{total(id)})
		}
	case "SELECT COALESCE(SUM(total_due_cents), 0) FROM orders":
		cols = []string{"sum"}
		var sum int64
		for id := int64(1); id <= orders; id++ {
			sum += total(id)
		}
		data = [][]driver.Value{{sum}}
	default:
		return nil, fmt.Errorf("unexpected query %q", query)
	}
	for _, row := range data {
		for _, v := range row {
			switch v := v.(type) {
			case string:
				c.db.bytes.Add(int64(len(v)))
			case int64:
				c.db.bytes.Add(8)
			}
		}
	}
	return &fakeRows{cols: cols, data: data}, nil
}

type fakeRows struct {
	cols []string
	data [][]driver.Value
}

func (r *fakeRows) Columns() []string { return r.cols }
func (r *fakeRows) Close() error      { return nil }
func (r *fakeRows) Next(dest []driver.Value) error {
	if len(r.data) == 0 {
		return io.EOF
	}
	copy(dest, r.data[0])
	r.data = r.data[1:]
	return nil
}

var registerOnce sync.Once
var shared = &fakeDB{}

func open(t *testing.T) (*sql.DB, *fakeDB) {
	registerOnce.Do(func() { sql.Register("extraneous-fake", shared) })
	db, err := sql.Open("extraneous-fake", "")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db, shared
}

// namesOnClient is the extraneous version: every column of every product, filtered and projected
// in Go.
func namesOnClient(ctx context.Context, db *sql.DB, category int64) ([]ProductName, error) {
	rows, err := db.QueryContext(ctx, "SELECT * FROM products")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ProductName
	for rows.Next() {
		var p ProductName
		var cat, price int64
		var start, desc string
		if err := rows.Scan(&p.ID, &cat, &p.Name, &price, &start, &desc); err != nil {
			return nil, err
		}
		if cat == category {
			out = append(out, p)
		}
	}
	return out, rows.Err()
}

// totalOnClient is the extraneous version: every order total, summed in Go.
func totalOnClient(ctx context.Context, db *sql.DB) (int64, error) {
	rows, err := db.QueryContext(ctx, "SELECT total_due_cents FROM orders")
	if err != nil {
		return 0, err
	}
	defer rows.Close()
	var sum int64
	for rows.Next() {
		var v int64
		if err := rows.Scan(&v); err != nil {
			return 0, err
		}
		sum += v
	}
	return sum, rows.Err()
}

// measure runs fn alone and returns the bytes the database sent for it.
var measureMu sync.Mutex

func measure(t *testing.T, fn func(*sql.DB) error) int64 {
	measureMu.Lock()
	defer measureMu.Unlock()
	db, fake := open(t)
	before := fake.bytes.Load()
	if err := fn(db); err != nil {
		t.Fatal(err)
	}
	return fake.bytes.Load() - before
}

func TestProductNamesFetchesOnlyWhatThePageShows(t *testing.T) {
	ctx := context.Background()
	var fixed, extraneous []ProductName
	fixedBytes := measure(t, func(db *sql.DB) (err error) { fixed, err = ProductNames(ctx, db, 3); return })
	extraBytes := measure(t, func(db *sql.DB) (err error) { extraneous, err = namesOnClient(ctx, db, 3); return })
	if !reflect.DeepEqual(fixed, extraneous) || len(fixed) != products/categories {
		t.Fatalf("names differ: %d and %d", len(fixed), len(extraneous))
	}
	// 100 rows of id and name against 1000 rows of every column.
	if fixedBytes != 1889 || extraBytes != 1044893 {
		t.Fatalf("bytes = %d and %d", fixedBytes, extraBytes)
	}
}

func TestTotalDueSumsInTheDatabase(t *testing.T) {
	ctx := context.Background()
	var fixed, extraneous int64
	fixedBytes := measure(t, func(db *sql.DB) (err error) { fixed, err = TotalDue(ctx, db); return })
	extraBytes := measure(t, func(db *sql.DB) (err error) { extraneous, err = totalOnClient(ctx, db); return })
	if fixed != extraneous {
		t.Fatalf("totals differ: %d and %d", fixed, extraneous)
	}
	if fixedBytes != 8 || extraBytes != 8*orders {
		t.Fatalf("bytes = %d and %d", fixedBytes, extraBytes)
	}
}
