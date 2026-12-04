package onlineddl

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"reflect"
	"strings"
	"testing"
	"time"
)

// pgError stands in for *pgconn.PgError.
type pgError struct{ code, msg string }

func (e *pgError) Error() string    { return e.msg + " (SQLSTATE " + e.code + ")" }
func (e *pgError) SQLState() string { return e.code }

// fake is a tiny database/sql driver that logs statements. buildErr fails the CREATE INDEX;
// leftover says what pg_index then holds: "invalid", "valid" or "" (no index). It has no
// locks; the real behavior was checked on postgres:17.12
// (research/verify/online-ddl/verify-snippets.sh).
type fake struct {
	log      []string
	buildErr error
	leftover string
}

type conn struct{ f *fake }

func (c *conn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *conn) Close() error                        { return nil }
func (c *conn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

func (c *conn) ExecContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Result, error) {
	c.f.log = append(c.f.log, q)
	if strings.HasPrefix(q, "CREATE") && c.f.buildErr != nil {
		return nil, c.f.buildErr
	}
	return driver.RowsAffected(0), nil
}

func (c *conn) QueryContext(_ context.Context, q string, _ []driver.NamedValue) (driver.Rows, error) {
	c.f.log = append(c.f.log, "SELECT indisvalid")
	switch c.f.leftover {
	case "invalid":
		return &rows{values: [][]driver.Value{{false}}}, nil
	case "valid":
		return &rows{values: [][]driver.Value{{true}}}, nil
	}
	return &rows{}, nil
}

type rows struct{ values [][]driver.Value }

func (r *rows) Columns() []string { return []string{"indisvalid"} }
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

func newFake(t *testing.T, f *fake) *sql.DB {
	t.Helper()
	db := sql.OpenDB(connector{f})
	t.Cleanup(func() { db.Close() })
	return db
}

var byCustomer = Index{Name: "idx_customer", Table: "orders", Columns: "customer_id"}

func TestSQL(t *testing.T) {
	got, err := Index{Name: "idx_u", Table: "orders", Columns: "customer_id", Unique: true}.SQL()
	if err != nil || got != "CREATE UNIQUE INDEX CONCURRENTLY idx_u ON orders (customer_id)" {
		t.Fatalf("got %q, %v", got, err)
	}
	if _, err := (Index{Name: "x; DROP TABLE orders", Table: "orders", Columns: "a"}).SQL(); err == nil {
		t.Fatal("a name that is not a plain identifier must be refused")
	}
}

func TestCreateConcurrentlySetsAndResetsLockTimeout(t *testing.T) {
	f := &fake{}
	if err := CreateConcurrently(context.Background(), newFake(t, f), byCustomer, 2*time.Second); err != nil {
		t.Fatal(err)
	}
	want := []string{
		"SET lock_timeout = 2000",
		"CREATE INDEX CONCURRENTLY idx_customer ON orders (customer_id)",
		"RESET lock_timeout",
	}
	if !reflect.DeepEqual(f.log, want) {
		t.Fatalf("log=%q", f.log)
	}
}

func TestCreateConcurrentlyDropsTheInvalidIndexAFailedBuildLeft(t *testing.T) {
	dup := &pgError{"23505", `could not create unique index "idx_customer"`}
	f := &fake{buildErr: dup, leftover: "invalid"}
	err := CreateConcurrently(context.Background(), newFake(t, f), byCustomer, 0)
	if !errors.Is(err, ErrInvalidIndexDropped) || !errors.Is(err, dup) {
		t.Fatalf("err=%v", err)
	}
	if f.log[len(f.log)-1] != "DROP INDEX CONCURRENTLY IF EXISTS idx_customer" {
		t.Fatalf("log=%q", f.log)
	}
}

func TestCreateConcurrentlyLeavesOtherIndexesAlone(t *testing.T) {
	timeout := &pgError{"55P03", "canceling statement due to lock timeout"}
	for _, leftover := range []string{"", "valid"} {
		f := &fake{buildErr: timeout, leftover: leftover}
		err := CreateConcurrently(context.Background(), newFake(t, f), byCustomer, time.Second)
		if !errors.Is(err, timeout) || errors.Is(err, ErrInvalidIndexDropped) {
			t.Fatalf("leftover=%q err=%v", leftover, err)
		}
		for _, q := range f.log {
			if strings.HasPrefix(q, "DROP") {
				t.Fatalf("leftover=%q dropped: %q", leftover, f.log)
			}
		}
	}
}
