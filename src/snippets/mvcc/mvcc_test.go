package mvcc

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"testing"
)

func allCommitted(uint64) bool { return true }

// The heap page from research/verify/mvcc (postgresql/versions), ids renumbered from 100.
var heap = []Tuple{{100, 101}, {101, 102}, {102, 103}, {103, 0}}

func TestTupleVisible(t *testing.T) {
	long := Snapshot{Xmin: 101, Xmax: 101}
	fresh := Snapshot{Xmin: 104, Xmax: 104}
	for i, tuple := range heap {
		if got, want := TupleVisible(tuple, long, allCommitted), i == 0; got != want {
			t.Errorf("long snapshot, tuple %d: got %v", i, got)
		}
		if got, want := TupleVisible(tuple, fresh, allCommitted), i == 3; got != want {
			t.Errorf("new snapshot, tuple %d: got %v", i, got)
		}
	}
	running := Snapshot{Xmin: 103, Xmax: 105, Xip: []uint64{103}}
	if TupleVisible(Tuple{103, 0}, running, allCommitted) {
		t.Error("saw a version of a running transaction")
	}
}

func TestRemovable(t *testing.T) {
	count := func(horizon uint64) (n int) {
		for _, tuple := range heap {
			if Removable(tuple, horizon, allCommitted) {
				n++
			}
		}
		return n
	}
	if got := count(101); got != 0 {
		t.Errorf("horizon held by the long snapshot: removable = %d, want 0", got)
	}
	if got := count(104); got != 3 {
		t.Errorf("after commit: removable = %d, want 3", got)
	}
}

func TestConsistentRead(t *testing.T) {
	chain := []Version{{33, 13}, {32, 12}, {31, 11}, {10, 10}}
	old := ReadView{UpLimitID: 31, LowLimitID: 31}
	if v, ok, n := ConsistentRead(chain, old); !ok || v != 10 || n != 4 {
		t.Errorf("old view: got %d %v %d", v, ok, n)
	}
	fresh := ReadView{UpLimitID: 34, LowLimitID: 34}
	if v, ok, n := ConsistentRead(chain, fresh); !ok || v != 13 || n != 1 {
		t.Errorf("new view: got %d %v %d", v, ok, n)
	}
	active := ReadView{UpLimitID: 20, LowLimitID: 25, IDs: []uint64{22}}
	if active.ChangesVisible(22) || !active.ChangesVisible(21) || active.ChangesVisible(25) {
		t.Error("changes_visible rules")
	}
}

// fakeDriver answers the two CheckMVCC queries with fixed rows.
type fakeDriver struct{ backlog int64 }

func (f fakeDriver) Open(string) (driver.Conn, error) { return fakeConn(f), nil }

type fakeConn fakeDriver

func (c fakeConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c fakeConn) Close() error                        { return nil }
func (c fakeConn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }
func (c fakeConn) QueryContext(_ context.Context, query string, _ []driver.NamedValue) (driver.Rows, error) {
	if strings.Contains(query, "INNODB_METRICS") {
		return &fakeRows{cols: []string{"count"}, data: [][]driver.Value{{c.backlog}}}, nil
	}
	return &fakeRows{cols: []string{"id", "state", "age"}, data: [][]driver.Value{
		{int64(12), "RUNNING", int64(900)},
		{int64(13), "RUNNING", int64(2)},
	}}, nil
}

type fakeRows struct {
	cols []string
	data [][]driver.Value
}

func (r *fakeRows) Columns() []string { return r.cols }
func (r *fakeRows) Close() error      { return nil }
func (r *fakeRows) Next(dest []driver.Value) error {
	if len(r.data) == 0 {
		return io.EOF
	}
	copy(dest, r.data[0])
	r.data = r.data[1:]
	return nil
}

func TestCheckMVCC(t *testing.T) {
	sql.Register("mvcc-fake", fakeDriver{backlog: 10003})
	db, err := sql.Open("mvcc-fake", "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	r, err := CheckMVCC(context.Background(), db, MySQL, 60)
	if err != nil {
		t.Fatal(err)
	}
	if r.Backlog != 10003 || len(r.OldTransactions) != 1 || r.OldTransactions[0].ID != 12 {
		t.Errorf("got %+v", r)
	}
}
