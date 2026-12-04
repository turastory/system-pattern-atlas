package writeaheadlog

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"testing"
)

// The positions and sizes recorded on postgres:17.12 in
// site/evidence/verify/write-ahead-log/results.tsv (scenario crash-recovery): an INSERT moved
// pg_current_wal_lsn from 0/1532300 to 0/1532420, and pg_wal_lsn_diff said 288.
func TestParseLSNMatchesPgWalLsnDiff(t *testing.T) {
	before, err := ParseLSN("0/1532300")
	if err != nil {
		t.Fatal(err)
	}
	after, _ := ParseLSN("0/1532420")
	if got := int64(after - before); got != 288 {
		t.Fatalf("diff = %d, want 288", got)
	}
	high, _ := ParseLSN("16/B374D848")
	if high.String() != "16/B374D848" || uint64(high) != 0x16_B374D848 {
		t.Fatalf("high = %s (%d)", high, uint64(high))
	}
	if _, err := ParseLSN("not an lsn"); err == nil {
		t.Fatal("want an error")
	}
}

// fake answers the LSN queries from a script, one value per query, in order.
type fake struct{ answers []string }

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

func (c *conn) QueryContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Rows, error) {
	if !strings.Contains(q, "pg_current_wal_") || len(c.f.answers) == 0 {
		return nil, errors.New("unexpected query: " + q)
	}
	answer := c.f.answers[0]
	c.f.answers = c.f.answers[1:]
	return &rows{value: answer}, nil
}

type rows struct {
	value string
	done  bool
}

func (r *rows) Columns() []string { return []string{"lsn"} }
func (r *rows) Close() error      { return nil }
func (r *rows) Next(dest []driver.Value) error {
	if r.done {
		return io.EOF
	}
	r.done = true
	dest[0] = r.value
	return nil
}

type connector struct{ f *fake }

func (c connector) Connect(context.Context) (driver.Conn, error) { return &conn{c.f}, nil }
func (c connector) Driver() driver.Driver                        { return nil }

func open(answers ...string) *sql.DB {
	db := sql.OpenDB(connector{&fake{answers: answers}})
	db.SetMaxOpenConns(1)
	return db
}

func TestWALBytes(t *testing.T) {
	db := open("0/1532300", "0/1532420")
	ran := false
	got, err := WALBytes(context.Background(), db, func(context.Context) error { ran = true; return nil })
	if err != nil || !ran || got != 288 {
		t.Fatalf("WALBytes = %d, %v (ran %v), want 288", got, err, ran)
	}
}

func TestWALBytesReturnsTheOperationsError(t *testing.T) {
	boom := errors.New("boom")
	_, err := WALBytes(context.Background(), open("0/1"), func(context.Context) error { return boom })
	if !errors.Is(err, boom) {
		t.Fatalf("err = %v, want boom", err)
	}
}

// With synchronous_commit = off, three INSERTs left 600 bytes between the insert and flush
// positions (results.tsv, sync-commit-off-1). The run recorded only that difference; the two
// positions below are made-up examples 600 bytes apart, not values from the run.
func TestUnflushedBytes(t *testing.T) {
	got, err := UnflushedBytes(context.Background(), open("0/3000258", "0/3000000"))
	if err != nil || got != 600 {
		t.Fatalf("UnflushedBytes = %d, %v, want 600", got, err)
	}
}
