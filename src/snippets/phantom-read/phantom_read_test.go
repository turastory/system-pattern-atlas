package phantomread

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"reflect"
	"sort"
	"strings"
	"testing"
)

type order struct {
	id, amount int64
	settled    bool
}

// fake is a tiny database/sql driver holding one day's orders. It answers the package's
// statements, logs them with the transaction options, and calls between after each SELECT so a
// test can add an order committed by someone else at that point. It has no snapshots or locks.
type fake struct {
	log     []string
	orders  []*order
	between func(f *fake)
}

func (f *fake) Open(string) (driver.Conn, error) { return &conn{f}, nil }

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return c.BeginTx(context.Background(), driver.TxOptions{}) }

func (c *conn) BeginTx(_ context.Context, opts driver.TxOptions) (driver.Tx, error) {
	entry := "BEGIN"
	if opts.Isolation != driver.IsolationLevel(sql.LevelDefault) {
		entry += " " + sql.IsolationLevel(opts.Isolation).String()
	}
	if opts.ReadOnly {
		entry += " READ ONLY"
	}
	c.f.log = append(c.f.log, entry)
	return &tx{c.f}, nil
}

func (c *conn) QueryContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Rows, error) {
	f := c.f
	f.log = append(f.log, strings.TrimSuffix(strings.Join(strings.Fields(q)[:2], " "), ","))
	r := &rows{}
	switch {
	case strings.HasPrefix(q, "SELECT COUNT(*)"):
		var total int64
		for _, o := range f.orders {
			total += o.amount
		}
		r = &rows{cols: []string{"count", "total"}, values: [][]driver.Value{{int64(len(f.orders)), total}}}
	case strings.Contains(q, "NOT settled"):
		r.cols = []string{"id", "amount"}
		for _, o := range f.orders {
			if !o.settled {
				r.values = append(r.values, []driver.Value{o.id, o.amount})
			}
		}
	default: // largest first
		sorted := append([]*order(nil), f.orders...)
		sort.Slice(sorted, func(i, j int) bool { return sorted[i].amount > sorted[j].amount })
		r.cols = []string{"id"}
		for _, o := range sorted[:min(3, len(sorted))] {
			r.values = append(r.values, []driver.Value{o.id})
		}
	}
	if f.between != nil {
		f.between(f)
	}
	return r, nil
}

func (c *conn) ExecContext(_ context.Context, q string, args []driver.NamedValue) (driver.Result, error) {
	c.f.log = append(c.f.log, "UPDATE")
	for _, a := range args {
		for _, o := range c.f.orders {
			if o.id == a.Value.(int64) {
				o.settled = true
			}
		}
	}
	return driver.RowsAffected(len(args)), nil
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
func (c connector) Driver() driver.Driver                        { return c.f }

func newFake(t *testing.T) (*fake, *sql.DB) {
	t.Helper()
	f := &fake{orders: []*order{{id: 1, amount: 100}, {id: 2, amount: 250}}}
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return f, db
}

func lateOrder(f *fake) {
	for _, o := range f.orders {
		if o.id == 4 {
			return
		}
	}
	f.orders = append(f.orders, &order{id: 4, amount: 120})
}

const from, to = "2026-12-01 00:00", "2026-12-02 00:00"

func TestDailyReportUsesOneReadOnlyRepeatableReadTransaction(t *testing.T) {
	f, db := newFake(t)
	count, total, largest, err := DailyReport(context.Background(), db, from, to)
	if err != nil || count != 2 || total != 350 || !reflect.DeepEqual(largest, []int64{2, 1}) {
		t.Fatalf("got %d, %d, %v, %v", count, total, largest, err)
	}
	want := "BEGIN Repeatable Read READ ONLY,SELECT COUNT(*),SELECT id,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}

func TestSettleDaySettlesOnlyWhatItSummed(t *testing.T) {
	f, db := newFake(t)
	f.between = lateOrder
	ids, total, err := SettleDay(context.Background(), db, from, to)
	if err != nil || !reflect.DeepEqual(ids, []int64{1, 2}) || total != 350 {
		t.Fatalf("got %v, %d, %v; want [1 2], 350", ids, total, err)
	}
	if late := f.orders[2]; late.settled {
		t.Fatal("order 4 arrived after the read but was settled")
	}
	if got := strings.Join(f.log, ","); got != "BEGIN,SELECT id,UPDATE,COMMIT" {
		t.Fatalf("statements = %s", got)
	}

	// The next run picks the late order up.
	ids, total, err = SettleDay(context.Background(), db, from, to)
	if err != nil || !reflect.DeepEqual(ids, []int64{4}) || total != 120 {
		t.Fatalf("second run got %v, %d, %v; want [4], 120", ids, total, err)
	}
}
