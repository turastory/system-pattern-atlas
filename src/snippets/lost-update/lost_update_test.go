package lostupdate

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"sync"
	"testing"
)

// fake is a tiny database/sql driver holding one counter row (id 1). It understands the
// package's statements, logs them, and calls afterSelect after each plain SELECT so a test can
// slip in another writer's commit between read and write. It has no locks.
type fake struct {
	mu          sync.Mutex
	log         []string
	value       int64
	version     int64
	selects     int
	afterSelect func(f *fake, n int)
}

func (f *fake) Open(string) (driver.Conn, error) { return &conn{f}, nil }

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return c.BeginTx(context.Background(), driver.TxOptions{}) }

func (c *conn) BeginTx(context.Context, driver.TxOptions) (driver.Tx, error) {
	c.f.log = append(c.f.log, "BEGIN")
	return &tx{c.f}, nil
}

func arg(args []driver.NamedValue, i int) int64 { return args[i].Value.(int64) }

func (c *conn) QueryContext(_ context.Context, q string, args []driver.NamedValue) (driver.Rows, error) {
	f := c.f
	f.mu.Lock()
	defer f.mu.Unlock()
	if strings.HasSuffix(q, "FOR UPDATE") {
		f.log = append(f.log, "SELECT FOR UPDATE")
	} else {
		f.log = append(f.log, "SELECT")
	}
	if arg(args, 0) != 1 {
		return &rows{}, nil
	}
	r := &rows{cols: []string{"value", "version"}, values: [][]driver.Value{{f.value, f.version}}}
	if strings.HasPrefix(q, "SELECT value FROM") {
		r = &rows{cols: []string{"value"}, values: [][]driver.Value{{f.value}}}
	}
	if !strings.HasSuffix(q, "FOR UPDATE") && f.afterSelect != nil {
		f.selects++
		f.afterSelect(f, f.selects)
	}
	return r, nil
}

func (c *conn) ExecContext(_ context.Context, q string, args []driver.NamedValue) (driver.Result, error) {
	f := c.f
	f.mu.Lock()
	defer f.mu.Unlock()
	f.log = append(f.log, "UPDATE")
	switch {
	case strings.Contains(q, "value = value + ?"):
		if arg(args, 1) != 1 {
			return driver.RowsAffected(0), nil
		}
		f.value += arg(args, 0)
	case strings.Contains(q, "AND version = ?"):
		if arg(args, 1) != 1 || arg(args, 2) != f.version {
			return driver.RowsAffected(0), nil
		}
		f.value, f.version = arg(args, 0), f.version+1
	default:
		f.value = arg(args, 0)
	}
	return driver.RowsAffected(1), nil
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

func open(t *testing.T, f *fake) *sql.DB {
	t.Helper()
	db := sql.OpenDB(connector{f})
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return db
}

// concurrentAdd is another writer adding 5 with a version check and committing.
func concurrentAdd(f *fake, _ int) { f.value, f.version = f.value+5, f.version+1 }

func plusOne(v int64) int64 { return v + 1 }

func TestAddAtomically(t *testing.T) {
	f := &fake{value: 10}
	db := open(t, f)
	if err := AddAtomically(context.Background(), db, 1, 2); err != nil || f.value != 12 {
		t.Fatalf("err = %v, value = %d; want nil, 12", err, f.value)
	}
	if err := AddAtomically(context.Background(), db, 2, 1); err == nil {
		t.Fatal("missing counter: want an error")
	}
}

func TestUpdateLockedReadsWithForUpdateInsideTheTransaction(t *testing.T) {
	f := &fake{value: 10}
	if err := UpdateLocked(context.Background(), open(t, f), 1, plusOne); err != nil || f.value != 11 {
		t.Fatalf("err = %v, value = %d; want nil, 11", err, f.value)
	}
	want := "BEGIN,SELECT FOR UPDATE,UPDATE,COMMIT"
	if got := strings.Join(f.log, ","); got != want {
		t.Fatalf("statements = %s, want %s", got, want)
	}
}

func TestUpdateWithVersionRereadsAfterAConcurrentWrite(t *testing.T) {
	f := &fake{value: 10, version: 3}
	f.afterSelect = func(f *fake, n int) {
		if n == 1 {
			concurrentAdd(f, n)
		}
	}
	if err := UpdateWithVersion(context.Background(), open(t, f), 1, plusOne, 5); err != nil {
		t.Fatal(err)
	}
	// Both changes survive: 10 + 5 (theirs) + 1 (ours).
	if f.value != 16 || f.version != 5 {
		t.Fatalf("value, version = %d, %d; want 16, 5", f.value, f.version)
	}
	if got := strings.Join(f.log, ","); got != "SELECT,UPDATE,SELECT,UPDATE" {
		t.Fatalf("statements = %s", got)
	}
}

func TestUpdateWithVersionGivesUp(t *testing.T) {
	f := &fake{value: 10, version: 3, afterSelect: concurrentAdd}
	err := UpdateWithVersion(context.Background(), open(t, f), 1, plusOne, 3)
	if !errors.Is(err, ErrVersionConflict) {
		t.Fatalf("err = %v, want ErrVersionConflict", err)
	}
	if f.value != 25 {
		t.Fatalf("value = %d, want 25 (only the other writer's three changes)", f.value)
	}
}
