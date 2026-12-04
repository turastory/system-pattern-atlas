package serializable

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"
)

// pgError mimics the SQLState() method of pgx and lib/pq errors.
type pgError struct{ code string }

func (e *pgError) Error() string    { return "pq: " + e.code }
func (e *pgError) SQLState() string { return e.code }

// fake is a tiny database/sql driver: it logs statements and fails COMMIT on demand.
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
	c.f.record(fmt.Sprintf("BEGIN %s read_only=%v", sql.IsolationLevel(opts.Isolation), opts.ReadOnly))
	return &tx{c.f}, nil
}

func (c *conn) ExecContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Result, error) {
	c.f.record(q)
	return driver.RowsAffected(0), nil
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

var noWait = Retry{MaxAttempts: 3, Sleep: func(time.Duration) {}}

func TestRunsAgainFromTheStartAfterSerializationFailure(t *testing.T) {
	f := &fake{commitFails: []error{&pgError{"40001"}}}
	calls := 0
	err := Run(context.Background(), open(t, f), noWait, func(tx *sql.Tx) error {
		calls++
		_, err := tx.Exec("UPDATE doctors SET on_call = false WHERE name = 'Bob'")
		return err
	})
	if err != nil || calls != 2 {
		t.Fatalf("Run = %v after %d calls, want nil after 2", err, calls)
	}
	want := "BEGIN Serializable read_only=false,UPDATE doctors SET on_call = false WHERE name = 'Bob',COMMIT," +
		"BEGIN Serializable read_only=false,UPDATE doctors SET on_call = false WHERE name = 'Bob',COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}

func TestGivesUpAfterMaxAttemptsAndKeepsOtherErrors(t *testing.T) {
	failure := &pgError{"40001"}
	f := &fake{commitFails: []error{failure, failure, failure}}
	err := Run(context.Background(), open(t, f), noWait, func(*sql.Tx) error { return nil })
	if !errors.Is(err, failure) {
		t.Fatalf("err = %v, want the third 40001", err)
	}

	deadlock := &pgError{"40P01"}
	calls := 0
	err = Run(context.Background(), open(t, &fake{}), noWait, func(*sql.Tx) error { calls++; return deadlock })
	if !errors.Is(err, deadlock) || calls != 1 {
		t.Fatalf("err = %v after %d calls, want 40P01 after 1", err, calls)
	}
}

func TestReportIsReadOnlyDeferrableWithoutRetry(t *testing.T) {
	f := &fake{commitFails: []error{&pgError{"40001"}}}
	calls := 0
	err := Report(context.Background(), open(t, f), func(*sql.Tx) error { calls++; return nil })
	if !IsSerializationFailure(err) || calls != 1 {
		t.Fatalf("Report = %v after %d calls, want the COMMIT error after 1", err, calls)
	}
	want := "BEGIN Serializable read_only=true,SET TRANSACTION DEFERRABLE,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}
