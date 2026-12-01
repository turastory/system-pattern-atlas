package deadlock

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"io"
	"reflect"
	"strings"
	"testing"
	"time"
)

// pgError stands in for *pgconn.PgError: only SQLState matters to the package.
type pgError struct{ code string }

func (e *pgError) Error() string    { return "ERROR: deadlock detected (SQLSTATE " + e.code + ")" }
func (e *pgError) SQLState() string { return e.code }

// fake is a tiny database/sql driver over two balances. failUpdates makes that many UPDATEs
// fail with failWith, to stand in for PostgreSQL choosing this transaction as the victim. It has
// no locks; the real behavior was checked on postgres:17.12
// (research/verify/deadlock/verify-snippets.sh).
type fake struct {
	balance     map[int64]int64
	log         []string
	failUpdates int
	failWith    error
}

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { c.f.log = append(c.f.log, "BEGIN"); return &tx{c.f}, nil }

func (c *conn) QueryContext(_ context.Context, q string, args []driver.NamedValue) (driver.Rows, error) {
	id := args[0].Value.(int64)
	c.f.log = append(c.f.log, fmt.Sprintf("LOCK %d", id))
	return &rows{values: [][]driver.Value{{c.f.balance[id]}}}, nil
}

func (c *conn) ExecContext(_ context.Context, q string, args []driver.NamedValue) (driver.Result, error) {
	id, amount := args[0].Value.(int64), args[1].Value.(int64)
	c.f.log = append(c.f.log, fmt.Sprintf("UPDATE %d", id))
	if c.f.failUpdates > 0 {
		c.f.failUpdates--
		return nil, c.f.failWith
	}
	if strings.Contains(q, "balance - $2") {
		amount = -amount
	}
	c.f.balance[id] += amount
	return driver.RowsAffected(1), nil
}

type tx struct{ f *fake }

func (t *tx) Commit() error   { t.f.log = append(t.f.log, "COMMIT"); return nil }
func (t *tx) Rollback() error { t.f.log = append(t.f.log, "ROLLBACK"); return nil }

type rows struct{ values [][]driver.Value }

func (r *rows) Columns() []string { return []string{"balance"} }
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
	f := &fake{balance: map[int64]int64{1: 100, 2: 100}}
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return f, db
}

func TestIsDeadlock(t *testing.T) {
	if !IsDeadlock(fmt.Errorf("wrapped: %w", &pgError{"40P01"})) {
		t.Fatal("40P01 should be a deadlock")
	}
	if IsDeadlock(&pgError{"40001"}) || IsDeadlock(errors.New("plain")) {
		t.Fatal("only 40P01 is a deadlock")
	}
}

func TestTransferLocksInAscendingIDOrder(t *testing.T) {
	f, db := newFake(t)
	if err := Transfer(context.Background(), db, 2, 1, 30); err != nil {
		t.Fatal(err)
	}
	want := []string{"BEGIN", "LOCK 1", "LOCK 2", "UPDATE 2", "UPDATE 1", "COMMIT"}
	if !reflect.DeepEqual(f.log, want) {
		t.Fatalf("statements = %v\nwant %v", f.log, want)
	}
	if f.balance[1] != 130 || f.balance[2] != 70 {
		t.Fatalf("balances = %v", f.balance)
	}
}

func TestTransferRetriesTheWholeTransactionAfter40P01(t *testing.T) {
	f, db := newFake(t)
	f.failUpdates, f.failWith = 1, &pgError{"40P01"}
	if err := Transfer(context.Background(), db, 1, 2, 10); err != nil {
		t.Fatal(err)
	}
	want := []string{"BEGIN", "LOCK 1", "LOCK 2", "UPDATE 1", "ROLLBACK",
		"BEGIN", "LOCK 1", "LOCK 2", "UPDATE 1", "UPDATE 2", "COMMIT"}
	if !reflect.DeepEqual(f.log, want) {
		t.Fatalf("statements = %v\nwant %v", f.log, want)
	}
}

func TestInTxWithRetryGivesUpAndSkipsOtherErrors(t *testing.T) {
	f, db := newFake(t)
	f.failUpdates, f.failWith = 10, &pgError{"40P01"}
	var waits []time.Duration
	r := Retry{MaxAttempts: 3, Sleep: func(d time.Duration) { waits = append(waits, d) }}
	update := func(tx *sql.Tx) error {
		_, err := tx.Exec("UPDATE accounts SET balance = balance + $2 WHERE id = $1", int64(1), int64(1))
		return err
	}
	if err := InTxWithRetry(context.Background(), db, r, update); !IsDeadlock(err) {
		t.Fatalf("err = %v, want the last 40P01", err)
	}
	if len(waits) != 2 {
		t.Fatalf("waited %d times, want 2", len(waits))
	}

	f.failUpdates, f.failWith, f.log = 1, &pgError{"55P03"}, nil
	if err := InTxWithRetry(context.Background(), db, r, update); err == nil {
		t.Fatal("55P03 should not be retried")
	}
	if got := strings.Join(f.log, ","); got != "BEGIN,UPDATE 1,ROLLBACK" {
		t.Fatalf("statements = %s", got)
	}

	f.failUpdates, f.log = 0, nil
	if err := Transfer(context.Background(), db, 1, 2, 1000); !errors.Is(err, ErrInsufficientFunds) {
		t.Fatalf("err = %v, want ErrInsufficientFunds", err)
	}
}
