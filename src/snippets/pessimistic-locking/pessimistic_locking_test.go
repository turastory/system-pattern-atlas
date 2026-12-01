package pessimisticlocking

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"testing"
	"time"
)

// pgError mimics the SQLState() method of pgx and lib/pq errors.
type pgError struct{ code string }

func (e *pgError) Error() string    { return "pq: " + e.code }
func (e *pgError) SQLState() string { return e.code }

// fake is a tiny database/sql driver. It logs statements, answers SELECTs with `row` (nil
// means no rows) and fails statements that `fail` picks. It has no locks.
type fake struct {
	log  []string
	row  []driver.Value
	fail func(q string) error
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

func compact(q string) string { return strings.Join(strings.Fields(q), " ") }

func (c *conn) run(q string) error {
	q = compact(q)
	c.f.log = append(c.f.log, q)
	if c.f.fail != nil {
		return c.f.fail(q)
	}
	return nil
}

func (c *conn) QueryContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Rows, error) {
	if err := c.run(q); err != nil {
		return nil, err
	}
	if c.f.row == nil {
		return &rows{}, nil
	}
	cols := make([]string, len(c.f.row))
	return &rows{cols: cols, values: [][]driver.Value{c.f.row}}, nil
}

func (c *conn) ExecContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Result, error) {
	if err := c.run(q); err != nil {
		return nil, err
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

func equal(t *testing.T, got, want []string) {
	t.Helper()
	if strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Fatalf("statements:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestReserveSeatWaitsUpToTheLockTimeout(t *testing.T) {
	f := &fake{row: []driver.Value{nil}}
	if err := ReserveSeat(context.Background(), open(t, f), 7, "alice", Wait(1500*time.Millisecond)); err != nil {
		t.Fatal(err)
	}
	equal(t, f.log, []string{
		"BEGIN",
		"SET LOCAL lock_timeout = '1500ms'",
		"SELECT reserved_by FROM seats WHERE id = $1 FOR UPDATE",
		"UPDATE seats SET reserved_by = $2 WHERE id = $1",
		"COMMIT",
	})
}

func TestReserveSeatWithNoWait(t *testing.T) {
	f := &fake{row: []driver.Value{nil}, fail: func(q string) error {
		if strings.HasSuffix(q, "FOR UPDATE NOWAIT") {
			return &pgError{LockNotAvailable}
		}
		return nil
	}}
	err := ReserveSeat(context.Background(), open(t, f), 7, "alice", 0)
	if !errors.Is(err, ErrBusy) {
		t.Fatalf("err = %v, want ErrBusy", err)
	}
	equal(t, f.log, []string{"BEGIN", "SELECT reserved_by FROM seats WHERE id = $1 FOR UPDATE NOWAIT", "ROLLBACK"})
}

func TestReserveSeatSeesTheReservationItWaitedFor(t *testing.T) {
	f := &fake{row: []driver.Value{"bob"}}
	err := ReserveSeat(context.Background(), open(t, f), 7, "alice", Wait(time.Second))
	if !errors.Is(err, ErrTaken) {
		t.Fatalf("err = %v, want ErrTaken", err)
	}
	if f.log[len(f.log)-1] != "ROLLBACK" {
		t.Fatalf("last statement %q, want ROLLBACK", f.log[len(f.log)-1])
	}
}

func TestClaimNextJobUsesSkipLockedAndCommitsWithTheJob(t *testing.T) {
	f := &fake{row: []driver.Value{int64(2), []byte(`{}`)}}
	var got []int64
	ok, err := ClaimNextJob(context.Background(), open(t, f), func(_ context.Context, j Job) error {
		got = append(got, j.ID)
		return nil
	})
	if err != nil || !ok || len(got) != 1 || got[0] != 2 {
		t.Fatalf("ok=%v err=%v got=%v", ok, err, got)
	}
	equal(t, f.log, []string{
		"BEGIN",
		"SELECT id, payload FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED",
		"UPDATE jobs SET status = 'done' WHERE id = $1",
		"COMMIT",
	})
}

func TestClaimNextJobReturnsFalseWhenNothingIsFree(t *testing.T) {
	f := &fake{}
	ok, err := ClaimNextJob(context.Background(), open(t, f), func(context.Context, Job) error { return nil })
	if ok || err != nil {
		t.Fatalf("ok=%v err=%v", ok, err)
	}
}

func TestClaimNextJobRollsBackWhenTheHandlerFails(t *testing.T) {
	f := &fake{row: []driver.Value{int64(2), []byte(`{}`)}}
	boom := errors.New("smtp down")
	_, err := ClaimNextJob(context.Background(), open(t, f), func(context.Context, Job) error { return boom })
	if !errors.Is(err, boom) {
		t.Fatalf("err = %v", err)
	}
	if f.log[len(f.log)-1] != "ROLLBACK" {
		t.Fatalf("last statement %q, want ROLLBACK", f.log[len(f.log)-1])
	}
}
