package keyset

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"io"
	"sort"
	"strings"
	"sync"
	"testing"
)

// fakeDB holds events in memory, three per second of created_at like the recorded runs, and
// answers the two queries of this package. insert adds a newer event between page reads.
type fakeDB struct {
	mu     sync.Mutex
	events []Event
}

func newFakeDB(n int) *fakeDB {
	d := &fakeDB{}
	for id := 1; id <= n; id++ {
		d.events = append(d.events, Event{ID: int64(id), CreatedAt: stamp(id / 3), Title: fmt.Sprintf("event %d", id)})
	}
	return d
}

func stamp(second int) string { return fmt.Sprintf("2026-01-01 00:%02d:%02d+00", second/60, second%60) }

func (d *fakeDB) insert(id int) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.events = append(d.events, Event{ID: int64(id), CreatedAt: stamp(3599), Title: "new"})
}

func (d *fakeDB) Open(string) (driver.Conn, error) { return &fakeConn{d}, nil }

type fakeConn struct{ db *fakeDB }

func (c *fakeConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *fakeConn) Close() error                        { return nil }
func (c *fakeConn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

// The timestamps share one format, so comparing them as strings keeps their order.
func before(e Event, createdAt string, id int64) bool {
	return e.CreatedAt < createdAt || (e.CreatedAt == createdAt && e.ID < id)
}

func (c *fakeConn) QueryContext(_ context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	if !strings.HasPrefix(query, columns) || !strings.Contains(query, order) {
		return nil, fmt.Errorf("unexpected query %q", query)
	}
	c.db.mu.Lock()
	sorted := append([]Event(nil), c.db.events...)
	c.db.mu.Unlock()
	sort.Slice(sorted, func(i, j int) bool { return !before(sorted[i], sorted[j].CreatedAt, sorted[j].ID) })
	limit := args[len(args)-1].Value.(int64)
	var data [][]driver.Value
	for _, e := range sorted {
		if strings.Contains(query, "WHERE (created_at, id) < ($1::timestamptz, $2)") &&
			!before(e, args[0].Value.(string), args[1].Value.(int64)) {
			continue
		}
		if int64(len(data)) == limit {
			break
		}
		data = append(data, []driver.Value{e.ID, e.CreatedAt, e.Title})
	}
	return &fakeRows{data: data}, nil
}

type fakeRows struct {
	data [][]driver.Value
	i    int
}

func (r *fakeRows) Columns() []string { return []string{"id", "created_at_text", "title"} }
func (r *fakeRows) Close() error      { return nil }
func (r *fakeRows) Next(dest []driver.Value) error {
	if r.i >= len(r.data) {
		return io.EOF
	}
	copy(dest, r.data[r.i])
	r.i++
	return nil
}

var registered sync.Map

func open(t *testing.T, d *fakeDB) *sql.DB {
	t.Helper()
	name := "fake-" + t.Name()
	if _, loaded := registered.LoadOrStore(name, true); !loaded {
		sql.Register(name, d)
	}
	db, err := sql.Open(name, "")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}

func TestPagesVisitEveryEventOnce(t *testing.T) {
	db := open(t, newFakeDB(100))
	seen := map[int64]bool{}
	after := ""
	for pages := 0; ; pages++ {
		events, next, err := Page(context.Background(), db, 20, after)
		if err != nil {
			t.Fatal(err)
		}
		for _, e := range events {
			if seen[e.ID] {
				t.Fatalf("event %d twice", e.ID)
			}
			seen[e.ID] = true
		}
		if next == "" {
			break
		}
		after = next
	}
	if len(seen) != 100 {
		t.Fatalf("saw %d events, want 100", len(seen))
	}
}

func TestNewEventsDoNotRepeatRowsOnTheNextPage(t *testing.T) {
	d := newFakeDB(100)
	db := open(t, d)
	first, next, err := Page(context.Background(), db, 20, "")
	if err != nil {
		t.Fatal(err)
	}
	for id := 1001; id <= 1005; id++ {
		d.insert(id)
	}
	second, _, err := Page(context.Background(), db, 20, next)
	if err != nil {
		t.Fatal(err)
	}
	if first[19].ID != 81 || second[0].ID != 80 {
		t.Fatalf("page 1 ends at %d, page 2 starts at %d", first[19].ID, second[0].ID)
	}
}

func TestRejectsABrokenCursor(t *testing.T) {
	db := open(t, newFakeDB(10))
	if _, _, err := Page(context.Background(), db, 5, "not a cursor"); err == nil {
		t.Fatal("want an error")
	}
	c, err := decodeCursor(EncodeCursor(Event{ID: 7, CreatedAt: "2026-01-01 00:00:02+00"}))
	if err != nil || c.ID != 7 || c.CreatedAt != "2026-01-01 00:00:02+00" {
		t.Fatalf("round trip = %+v, %v", c, err)
	}
}
