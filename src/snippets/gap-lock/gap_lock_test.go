package gaplock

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
)

// fake is a tiny database/sql driver: INSERT IGNORE adds a key once (0 rows affected after
// that), and the lock-wait query returns one canned row. It has no locks; the real behavior
// was checked on mysql:8.4.13 (research/verify/gap-lock/verify-snippets.sh).
type fake struct {
	keys map[string]bool
	log  []string
}

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

func (c *conn) ExecContext(_ context.Context, q string, args []driver.NamedValue) (driver.Result, error) {
	c.f.log = append(c.f.log, strings.Join(strings.Fields(q)[:3], " "))
	k := fmt.Sprintf("%d/%s", args[0].Value, args[1].Value)
	if c.f.keys[k] {
		return driver.RowsAffected(0), nil
	}
	c.f.keys[k] = true
	return driver.RowsAffected(1), nil
}

func (c *conn) QueryContext(context.Context, string, []driver.NamedValue) (driver.Rows, error) {
	return &rows{values: [][]driver.Value{{int64(51), int64(50), "room_nights", "PRIMARY",
		"X,GAP,INSERT_INTENTION", "X,GAP", "supremum pseudo-record"}}}, nil
}

type rows struct{ values [][]driver.Value }

func (r *rows) Columns() []string {
	return []string{"w", "b", "t", "i", "wm", "bm", "d"}
}
func (r *rows) Close() error { return nil }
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
	f := &fake{keys: map[string]bool{}}
	db := sql.OpenDB(connector{f})
	t.Cleanup(func() { db.Close() })
	return f, db
}

func TestBookRoomNightBooksOnceWithASingleInsert(t *testing.T) {
	f, db := newFake(t)
	ctx := context.Background()
	for i, want := range []bool{true, false} {
		got, err := BookRoomNight(ctx, db, 101, "2026-12-24", "kim")
		if err != nil || got != want {
			t.Fatalf("call %d: got %v, %v; want %v", i+1, got, err, want)
		}
	}
	if got, _ := BookRoomNight(ctx, db, 101, "2026-12-25", "lee"); !got {
		t.Fatal("another night of the same room should be free")
	}
	want := []string{"INSERT IGNORE INTO", "INSERT IGNORE INTO", "INSERT IGNORE INTO"}
	if !reflect.DeepEqual(f.log, want) {
		t.Fatalf("statements = %v", f.log)
	}
}

func TestLockWaitsScansEveryColumn(t *testing.T) {
	_, db := newFake(t)
	waits, err := LockWaits(context.Background(), db)
	want := []LockWait{{WaitingThread: 51, BlockingThread: 50, Table: "room_nights", Index: "PRIMARY",
		WaitingMode: "X,GAP,INSERT_INTENTION", BlockingMode: "X,GAP",
		LockData: sql.NullString{String: "supremum pseudo-record", Valid: true}}}
	if err != nil || !reflect.DeepEqual(waits, want) {
		t.Fatalf("got %+v, %v", waits, err)
	}
}
