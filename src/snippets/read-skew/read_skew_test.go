package readskew

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"testing"
)

// fake is a tiny database/sql driver: it logs statements and returns balances by account id.
type fake struct {
	mu       sync.Mutex
	log      []string
	balances map[string]int64
}

func (f *fake) record(s string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.log = append(f.log, s)
}

func (f *fake) Open(string) (driver.Conn, error) { return &conn{f}, nil }

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

func (c *conn) BeginTx(_ context.Context, opts driver.TxOptions) (driver.Tx, error) {
	c.f.record(fmt.Sprintf("BEGIN %s read_only=%v", sql.IsolationLevel(opts.Isolation), opts.ReadOnly))
	return &tx{c.f}, nil
}

func (c *conn) QueryContext(_ context.Context, q string, args []driver.NamedValue) (driver.Rows, error) {
	c.f.record(strings.Fields(q)[0])
	balance, ok := c.f.balances[args[0].Value.(string)]
	if !ok {
		return &rows{}, nil
	}
	return &rows{values: []int64{balance}}, nil
}

type tx struct{ f *fake }

func (t *tx) Commit() error   { t.f.record("COMMIT"); return nil }
func (t *tx) Rollback() error { t.f.record("ROLLBACK"); return nil }

type rows struct{ values []int64 }

func (r *rows) Columns() []string { return []string{"balance"} }
func (r *rows) Close() error      { return nil }
func (r *rows) Next(dest []driver.Value) error {
	if len(r.values) == 0 {
		return io.EOF
	}
	dest[0], r.values = r.values[0], r.values[1:]
	return nil
}

type connector struct{ f *fake }

func (c connector) Connect(context.Context) (driver.Conn, error) { return &conn{c.f}, nil }
func (c connector) Driver() driver.Driver                        { return c.f }

func open(t *testing.T, f *fake) *sql.DB {
	t.Helper()
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return db
}

func TestReadsEveryAccountInOneReadOnlySnapshot(t *testing.T) {
	f := &fake{balances: map[string]int64{"x": 50, "y": 50}}
	got, err := ReadBalances(context.Background(), open(t, f), []string{"x", "y"})
	if err != nil || got["x"] != 50 || got["y"] != 50 {
		t.Fatalf("ReadBalances = %v, %v; want x=50 y=50", got, err)
	}
	want := "BEGIN Repeatable Read read_only=true,SELECT,SELECT,COMMIT"
	if log := strings.Join(f.log, ","); log != want {
		t.Fatalf("statements = %s\nwant %s", log, want)
	}
}

func TestRollsBackWhenAnAccountIsMissing(t *testing.T) {
	f := &fake{balances: map[string]int64{"x": 50}}
	_, err := ReadBalances(context.Background(), open(t, f), []string{"x", "z"})
	if !errors.Is(err, sql.ErrNoRows) || !strings.Contains(err.Error(), "account z") {
		t.Fatalf("err = %v, want account z: sql.ErrNoRows", err)
	}
	if last := f.log[len(f.log)-1]; last != "ROLLBACK" {
		t.Fatalf("last statement = %s, want ROLLBACK", last)
	}
}
