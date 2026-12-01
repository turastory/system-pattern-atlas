package snapshotisolation

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"
)

// pgError mimics the SQLState() method of pgx and lib/pq errors.
type pgError struct{ code string }

func (e *pgError) Error() string    { return "pq: " + e.code }
func (e *pgError) SQLState() string { return e.code }

// fake is a tiny database/sql driver: it logs BEGIN with its level and fails COMMIT on demand.
type fake struct {
	mu          sync.Mutex
	log         []string
	commitFails []error // popped one per COMMIT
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
	mode := ""
	if opts.ReadOnly {
		mode = " read-only"
	}
	c.f.record("BEGIN " + sql.IsolationLevel(opts.Isolation).String() + mode)
	return &tx{c.f}, nil
}

func (c *conn) ExecContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Result, error) {
	c.f.record(strings.Fields(q)[0])
	return driver.RowsAffected(1), nil
}

type tx struct{ f *fake }

func (t *tx) Commit() error {
	t.f.record("COMMIT")
	t.f.mu.Lock()
	defer t.f.mu.Unlock()
	if len(t.f.commitFails) == 0 {
		return nil
	}
	err := t.f.commitFails[0]
	t.f.commitFails = t.f.commitFails[1:]
	return err
}

func (t *tx) Rollback() error { t.f.record("ROLLBACK"); return nil }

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

func update(tx *sql.Tx) error {
	_, err := tx.ExecContext(context.Background(), "UPDATE kv SET v = v + 1 WHERE k = 'x'")
	return err
}

func noSleep(time.Duration) {}

func TestUpdateRetriesOnWriteConflict(t *testing.T) {
	f := &fake{commitFails: []error{&pgError{"40001"}}}
	if err := Update(context.Background(), open(t, f), Retry{MaxAttempts: 3, Sleep: noSleep}, update); err != nil {
		t.Fatalf("Update = %v, want nil", err)
	}
	want := "BEGIN Repeatable Read,UPDATE,COMMIT,BEGIN Repeatable Read,UPDATE,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}

func TestUpdateKeepsOtherErrorsAndGivesUp(t *testing.T) {
	other := &pgError{"40P01"}
	f := &fake{commitFails: []error{other}}
	if err := Update(context.Background(), open(t, f), Retry{MaxAttempts: 3, Sleep: noSleep}, update); !errors.Is(err, other) {
		t.Fatalf("err = %v, want 40P01 without retry", err)
	}
	conflict := &pgError{"40001"}
	f = &fake{commitFails: []error{conflict, conflict}}
	if err := Update(context.Background(), open(t, f), Retry{MaxAttempts: 2, Sleep: noSleep}, update); !errors.Is(err, conflict) {
		t.Fatalf("err = %v, want the second 40001", err)
	}
	if n := strings.Count(strings.Join(f.log, ","), "BEGIN"); n != 2 {
		t.Fatalf("began %d times, want 2", n)
	}
}

func TestReadReportIsReadOnlyRepeatableRead(t *testing.T) {
	f := &fake{}
	err := ReadReport(context.Background(), open(t, f), func(tx *sql.Tx) error {
		_, err := tx.ExecContext(context.Background(), "SELECT 1")
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(f.log, ","); got != "BEGIN Repeatable Read read-only,SELECT,COMMIT" {
		t.Fatalf("statements = %s", got)
	}
}

func TestIsWriteConflict(t *testing.T) {
	if !IsWriteConflict(&pgError{"40001"}) || IsWriteConflict(&pgError{"40P01"}) || IsWriteConflict(errors.New("plain")) {
		t.Fatal("IsWriteConflict should match 40001 only")
	}
}
