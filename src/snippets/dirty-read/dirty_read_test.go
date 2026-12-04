package dirtyread

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"testing"
)

// fake is a tiny database/sql driver holding product stock. It logs BEGIN with the transaction
// options, the statements and the end of each transaction. It has no locks or versions.
type fake struct {
	log   []string
	stock map[int64]int64
}

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return c.BeginTx(context.Background(), driver.TxOptions{}) }

func (c *conn) BeginTx(_ context.Context, opts driver.TxOptions) (driver.Tx, error) {
	entry := "BEGIN " + sql.IsolationLevel(opts.Isolation).String()
	if opts.ReadOnly {
		entry += " READ ONLY"
	}
	c.f.log = append(c.f.log, entry)
	return &tx{c.f}, nil
}

func (c *conn) QueryContext(_ context.Context, q string, args []driver.NamedValue) (driver.Rows, error) {
	c.f.log = append(c.f.log, q)
	r := &rows{cols: []string{"stock"}}
	if stock, ok := c.f.stock[args[0].Value.(int64)]; ok {
		r.values = [][]driver.Value{{stock}}
	}
	return r, nil
}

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

func newFake(t *testing.T) (*fake, *sql.DB) {
	t.Helper()
	f := &fake{stock: map[int64]int64{1: 1}}
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return f, db
}

func TestReadCommittedStockAsksForReadCommittedReadOnly(t *testing.T) {
	f, db := newFake(t)
	stock, found, err := ReadCommittedStock(context.Background(), db, 1)
	if err != nil || !found || stock != 1 {
		t.Fatalf("got %d, %v, %v; want 1, true, nil", stock, found, err)
	}
	want := "BEGIN Read Committed READ ONLY,SELECT stock FROM products WHERE id = ?,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}

func TestReadCommittedStockReportsAMissingProduct(t *testing.T) {
	f, db := newFake(t)
	stock, found, err := ReadCommittedStock(context.Background(), db, 9)
	if err != nil || found || stock != 0 {
		t.Fatalf("got %d, %v, %v; want 0, false, nil", stock, found, err)
	}
	if last := f.log[len(f.log)-1]; last != "COMMIT" {
		t.Fatalf("last statement = %s, want COMMIT", last)
	}
}
