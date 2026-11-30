package writeskew

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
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
	onCall      int64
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
	c.f.record("BEGIN " + sql.IsolationLevel(opts.Isolation).String())
	return &tx{c.f}, nil
}

func (c *conn) QueryContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Rows, error) {
	c.f.record(strings.Fields(q)[0])
	return &rows{values: []int64{c.f.onCall}}, nil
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

type rows struct{ values []int64 }

func (r *rows) Columns() []string { return []string{"count"} }
func (r *rows) Close() error      { return nil }
func (r *rows) Next(dest []driver.Value) error {
	if len(r.values) == 0 {
		return io.EOF
	}
	dest[0], r.values = r.values[0], r.values[1:]
	return nil
}

func open(t *testing.T, f *fake) *sql.DB {
	t.Helper()
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return db
}

type connector struct{ f *fake }

func (c connector) Connect(context.Context) (driver.Conn, error) { return &conn{c.f}, nil }
func (c connector) Driver() driver.Driver                        { return c.f }

func TestRetriesWholeTransactionOnSerializationFailure(t *testing.T) {
	f := &fake{onCall: 2, commitFails: []error{&pgError{"40001"}}}
	left, err := GoOffCall(context.Background(), open(t, f), "Alice", 1234)
	if err != nil || !left {
		t.Fatalf("GoOffCall = %v, %v; want true, nil", left, err)
	}
	want := "BEGIN Serializable,SELECT,UPDATE,COMMIT,BEGIN Serializable,SELECT,UPDATE,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}

func TestStaysWhenFewerThanTwoOnCall(t *testing.T) {
	f := &fake{onCall: 1}
	left, err := GoOffCall(context.Background(), open(t, f), "Bob", 1234)
	if err != nil || left {
		t.Fatalf("GoOffCall = %v, %v; want false, nil", left, err)
	}
	if strings.Contains(strings.Join(f.log, ","), "UPDATE") {
		t.Fatalf("updated although only one doctor was on call: %v", f.log)
	}
}

func TestGivesUpAfterMaxAttemptsAndKeepsOtherErrors(t *testing.T) {
	serialization := &pgError{"40001"}
	f := &fake{onCall: 2, commitFails: []error{serialization, serialization, serialization}}
	r := Retry{MaxAttempts: 3, Sleep: func(time.Duration) {}}
	err := InSerializableTx(context.Background(), open(t, f), r, func(*sql.Tx) error { return nil })
	if !errors.Is(err, serialization) {
		t.Fatalf("err = %v, want the third 40001", err)
	}

	other := errors.New("boom")
	calls := 0
	err = InSerializableTx(context.Background(), open(t, &fake{}), r, func(*sql.Tx) error { calls++; return other })
	if !errors.Is(err, other) || calls != 1 {
		t.Fatalf("err = %v after %d calls, want boom after 1", err, calls)
	}
}

func TestIsRetryable(t *testing.T) {
	for code, want := range map[string]bool{"40001": true, "40P01": true, "23505": false} {
		if got := IsRetryable(&pgError{code}); got != want {
			t.Errorf("IsRetryable(%s) = %v, want %v", code, got, want)
		}
	}
	if IsRetryable(errors.New("plain")) {
		t.Error("plain error should not be retryable")
	}
}
