package metadatalock

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"
)

// pgError stands in for *pgconn.PgError: only SQLState matters to the package.
type pgError struct{ code string }

func (e *pgError) Error() string    { return "ERROR: canceling statement due to lock timeout" }
func (e *pgError) SQLState() string { return e.code }

// fake is a tiny database/sql driver that logs statements and fails the first failDDL ALTERs
// with failWith, to stand in for an open transaction holding a conflicting lock. It has no
// locks; the real behavior was checked on postgres:17.12
// (research/verify/metadata-lock/verify-snippets.sh).
type fake struct {
	log      []string
	failDDL  int
	failWith error
}

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { c.f.log = append(c.f.log, "BEGIN"); return &tx{c.f}, nil }

func (c *conn) ExecContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Result, error) {
	c.f.log = append(c.f.log, q)
	if strings.HasPrefix(q, "ALTER") && c.f.failDDL > 0 {
		c.f.failDDL--
		return nil, c.f.failWith
	}
	return driver.RowsAffected(0), nil
}

type tx struct{ f *fake }

func (t *tx) Commit() error   { t.f.log = append(t.f.log, "COMMIT"); return nil }
func (t *tx) Rollback() error { t.f.log = append(t.f.log, "ROLLBACK"); return nil }

type connector struct{ f *fake }

func (c connector) Connect(context.Context) (driver.Conn, error) { return &conn{c.f}, nil }
func (c connector) Driver() driver.Driver                        { return nil }

func newFake(t *testing.T, failDDL int, failWith error) (*fake, *sql.DB) {
	t.Helper()
	f := &fake{failDDL: failDDL, failWith: failWith}
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return f, db
}

func retryWithoutSleep(waits *[]time.Duration) Retry {
	r := DefaultRetry
	r.Sleep = func(d time.Duration) { *waits = append(*waits, d) }
	return r
}

const ddl = "ALTER TABLE orders ADD COLUMN coupon_id int"

func TestIsLockTimeout(t *testing.T) {
	if !IsLockTimeout(&pgError{LockNotAvailable}) {
		t.Fatal("55P03 should be a lock timeout")
	}
	if IsLockTimeout(&pgError{"57014"}) || IsLockTimeout(errors.New("plain")) || IsLockTimeout(nil) {
		t.Fatal("only 55P03 is a lock timeout")
	}
}

func TestAlterSetsLockTimeoutPerTransactionAndRetries(t *testing.T) {
	f, db := newFake(t, 2, &pgError{LockNotAvailable})
	var waits []time.Duration
	attempt, err := AlterWithLockTimeout(context.Background(), db, ddl, retryWithoutSleep(&waits))
	if err != nil || attempt != 3 {
		t.Fatalf("attempt=%d err=%v", attempt, err)
	}
	if !reflect.DeepEqual(waits, []time.Duration{time.Second, 2 * time.Second}) {
		t.Fatalf("waits=%v", waits)
	}
	once := []string{"BEGIN", "SET LOCAL lock_timeout = 2000", ddl}
	want := append(append(append(append(append([]string{}, once...), "ROLLBACK"), once...), "ROLLBACK"), once...)
	want = append(want, "COMMIT")
	if !reflect.DeepEqual(f.log, want) {
		t.Fatalf("log=%q", f.log)
	}
}

func TestAlterGivesUpAndSkipsOtherErrors(t *testing.T) {
	var waits []time.Duration
	_, db := newFake(t, 10, &pgError{LockNotAvailable})
	r := retryWithoutSleep(&waits)
	r.MaxAttempts = 3
	attempt, err := AlterWithLockTimeout(context.Background(), db, ddl, r)
	if !IsLockTimeout(err) || attempt != 3 {
		t.Fatalf("attempt=%d err=%v", attempt, err)
	}

	f, db := newFake(t, 1, &pgError{"42701"})
	attempt, err = AlterWithLockTimeout(context.Background(), db, ddl, retryWithoutSleep(&waits))
	if err == nil || IsLockTimeout(err) || attempt != 1 {
		t.Fatalf("attempt=%d err=%v log=%q", attempt, err, f.log)
	}
}

func TestAlterRefusesAZeroTimeout(t *testing.T) {
	_, db := newFake(t, 0, nil)
	r := DefaultRetry
	r.LockTimeout = 0
	if _, err := AlterWithLockTimeout(context.Background(), db, ddl, r); err == nil {
		t.Fatal("lock_timeout 0 turns the timeout off and must be refused")
	}
}
