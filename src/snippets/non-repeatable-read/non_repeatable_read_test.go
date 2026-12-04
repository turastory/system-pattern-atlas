package nonrepeatableread

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"testing"
)

// fake is a tiny database/sql driver holding product prices and orders. It logs the
// statements and the end of each transaction. It has no locks or snapshots.
type fake struct {
	log    []string
	prices map[int64]int64
	orders [][2]int64
}

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return c.BeginTx(context.Background(), driver.TxOptions{}) }

func (c *conn) BeginTx(context.Context, driver.TxOptions) (driver.Tx, error) {
	c.f.log = append(c.f.log, "BEGIN")
	return &tx{c.f}, nil
}

func (c *conn) QueryContext(_ context.Context, q string, args []driver.NamedValue) (driver.Rows, error) {
	c.f.log = append(c.f.log, q)
	r := &rows{cols: []string{"price"}}
	if price, ok := c.f.prices[args[0].Value.(int64)]; ok {
		r.values = [][]driver.Value{{price}}
	}
	return r, nil
}

func (c *conn) ExecContext(_ context.Context, q string, args []driver.NamedValue) (driver.Result, error) {
	c.f.log = append(c.f.log, strings.Join(strings.Fields(q)[:3], " "))
	c.f.orders = append(c.f.orders, [2]int64{args[0].Value.(int64), args[1].Value.(int64)})
	return result(len(c.f.orders)), nil
}

type result int64

func (r result) LastInsertId() (int64, error) { return int64(r), nil }
func (r result) RowsAffected() (int64, error) { return 1, nil }

type tx struct{ f *fake }

func (t *tx) Commit() error   { t.f.log = append(t.f.log, "COMMIT"); return nil }
func (t *tx) Rollback() error { t.f.log = append(t.f.log, "ROLLBACK"); return nil }

type rows struct {
	cols   []string
	values [][]driver.Value
}

func (r *rows) Columns() []string { return r.cols }
func (r *rows) Close() error      { return nil }
func (r *rows) Next(dest []driver.Value) error {
	if len(r.values) == 0 {
		return io.EOF
	}
	copy(dest, r.values[0])
	r.values = r.values[1:]
	return nil
}

type connector struct{ f *fake }

func (c connector) Connect(context.Context) (driver.Conn, error) { return &conn{c.f}, nil }
func (c connector) Driver() driver.Driver                        { return nil }

func newFake(t *testing.T, price int64) (*fake, *sql.DB) {
	t.Helper()
	f := &fake{prices: map[int64]int64{1: price}}
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return f, db
}

func TestCheckoutLocksChecksAndWritesTheOrder(t *testing.T) {
	f, db := newFake(t, 100)
	id, err := CheckoutAtShownPrice(context.Background(), db, 1, 100)
	if err != nil || id != 1 || len(f.orders) != 1 || f.orders[0] != [2]int64{1, 100} {
		t.Fatalf("got id %d, err %v, orders %v", id, err, f.orders)
	}
	want := "BEGIN,SELECT price FROM products WHERE id = ? FOR UPDATE,INSERT INTO orders,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}

func TestCheckoutRejectsAChangedPrice(t *testing.T) {
	f, db := newFake(t, 120)
	_, err := CheckoutAtShownPrice(context.Background(), db, 1, 100)
	var changed *PriceChangedError
	if !errors.As(err, &changed) || changed.Current != 120 || !changed.Found {
		t.Fatalf("err = %v, want PriceChangedError 100 to 120", err)
	}
	if len(f.orders) != 0 || f.log[len(f.log)-1] != "ROLLBACK" {
		t.Fatalf("orders %v, log %v", f.orders, f.log)
	}
}

func TestCheckoutRejectsADeletedProduct(t *testing.T) {
	_, db := newFake(t, 100)
	_, err := CheckoutAtShownPrice(context.Background(), db, 9, 100)
	var changed *PriceChangedError
	if !errors.As(err, &changed) || changed.Found {
		t.Fatalf("err = %v, want PriceChangedError with no product", err)
	}
}
