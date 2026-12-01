package isolationlevels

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
	c.f.record("BEGIN " + sql.IsolationLevel(opts.Isolation).String())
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

func TestBeginsAtTheRequestedLevelAndRetriesOnSerializationFailure(t *testing.T) {
	f := &fake{commitFails: []error{&pgError{"40001"}}}
	opts := Options{Level: sql.LevelRepeatableRead, Retryable: PostgresRetryable, MaxAttempts: 3, Sleep: noSleep}
	if err := RunInTx(context.Background(), open(t, f), opts, update); err != nil {
		t.Fatalf("RunInTx = %v, want nil", err)
	}
	want := "BEGIN Repeatable Read,UPDATE,COMMIT,BEGIN Repeatable Read,UPDATE,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s\nwant %s", got, want)
	}
}

func TestDoesNotRetryOtherErrorsOrWithoutAClassifier(t *testing.T) {
	unique := &pgError{"23505"}
	f := &fake{commitFails: []error{unique}}
	opts := Options{Level: sql.LevelSerializable, Retryable: PostgresRetryable, MaxAttempts: 3, Sleep: noSleep}
	if err := RunInTx(context.Background(), open(t, f), opts, update); !errors.Is(err, unique) {
		t.Fatalf("err = %v, want 23505", err)
	}
	if n := strings.Count(strings.Join(f.log, ","), "BEGIN"); n != 1 {
		t.Fatalf("began %d times, want 1", n)
	}

	serialization := &pgError{"40001"}
	f = &fake{commitFails: []error{serialization}}
	opts.Retryable = nil
	if err := RunInTx(context.Background(), open(t, f), opts, update); !errors.Is(err, serialization) {
		t.Fatalf("err = %v, want 40001 returned as is", err)
	}
}

func TestGivesUpAfterMaxAttempts(t *testing.T) {
	serialization := &pgError{"40001"}
	f := &fake{commitFails: []error{serialization, serialization, serialization}}
	opts := Options{Level: sql.LevelSerializable, Retryable: PostgresRetryable, MaxAttempts: 3, Sleep: noSleep}
	if err := RunInTx(context.Background(), open(t, f), opts, update); !errors.Is(err, serialization) {
		t.Fatalf("err = %v, want the third 40001", err)
	}
	if n := strings.Count(strings.Join(f.log, ","), "BEGIN"); n != 3 {
		t.Fatalf("began %d times, want 3", n)
	}
}

func TestPostgresRetryable(t *testing.T) {
	for code, want := range map[string]bool{"40001": true, "40P01": true, "23505": false, "55P03": false} {
		if got := PostgresRetryable(&pgError{code}); got != want {
			t.Errorf("PostgresRetryable(%s) = %v, want %v", code, got, want)
		}
	}
	if PostgresRetryable(errors.New("plain")) {
		t.Error("plain error should not be retryable")
	}
}
