package nplusone

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

// fakeDB answers the two queries of this package from memory and counts every query, the way a
// test can assert a query count to catch N+1 queries.
type fakeDB struct{ queries atomic.Int64 }

func (d *fakeDB) Open(string) (driver.Conn, error) { return &fakeConn{d}, nil }

type fakeConn struct{ db *fakeDB }

func (c *fakeConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *fakeConn) Close() error                        { return nil }
func (c *fakeConn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

// 1000 posts, written by authors 1 to 7 in turn.
func (c *fakeConn) QueryContext(_ context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	c.db.queries.Add(1)
	switch {
	case strings.HasPrefix(query, "SELECT id, author_id, title FROM posts"):
		limit := args[0].Value.(int64)
		var data [][]driver.Value
		for id := int64(1000); id > 1000-limit; id-- {
			data = append(data, []driver.Value{id, id%7 + 1, fmt.Sprintf("post %d", id)})
		}
		return &fakeRows{cols: []string{"id", "author_id", "title"}, data: data}, nil
	case strings.HasPrefix(query, "SELECT id, name FROM authors WHERE id IN ("):
		if got := strings.Count(query, "$"); got != len(args) {
			return nil, fmt.Errorf("%d placeholders for %d args", got, len(args))
		}
		var data [][]driver.Value
		for _, a := range args {
			id := a.Value.(int64)
			data = append(data, []driver.Value{id, fmt.Sprintf("author %d", id)})
		}
		return &fakeRows{cols: []string{"id", "name"}, data: data}, nil
	}
	return nil, fmt.Errorf("unexpected query %q", query)
}

type fakeRows struct {
	cols []string
	data [][]driver.Value
	i    int
}

func (r *fakeRows) Columns() []string { return r.cols }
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

func open(t *testing.T) (*sql.DB, *fakeDB) {
	t.Helper()
	d := &fakeDB{}
	name := "fake-" + t.Name()
	if _, loaded := registered.LoadOrStore(name, true); !loaded {
		sql.Register(name, d)
	}
	db, err := sql.Open(name, "")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db, d
}

func TestLazyLoadingSendsOneQueryPerPost(t *testing.T) {
	db, d := open(t)
	posts, err := LazyPostsWithAuthors(context.Background(), db, 100)
	if err != nil {
		t.Fatal(err)
	}
	if len(posts) != 100 || d.queries.Load() != 101 {
		t.Fatalf("posts=%d queries=%d, want 100 posts in 101 queries", len(posts), d.queries.Load())
	}
}

func TestPreloadingSendsTwoQueriesWhateverThePageSize(t *testing.T) {
	for _, limit := range []int{10, 100, 500} {
		t.Run(fmt.Sprint(limit), func(t *testing.T) {
			db, d := open(t)
			posts, err := PostsWithAuthors(context.Background(), db, limit)
			if err != nil {
				t.Fatal(err)
			}
			if len(posts) != limit || d.queries.Load() != 2 {
				t.Fatalf("posts=%d queries=%d, want 2 queries", len(posts), d.queries.Load())
			}
			first := posts[0]
			if first.ID != 1000 || first.Author.ID != 1000%7+1 || first.Author.Name != "author 7" {
				t.Fatalf("first post %+v", first)
			}
		})
	}
}

func TestPlaceholders(t *testing.T) {
	if got := Placeholders(3); got != "$1, $2, $3" {
		t.Fatalf("got %q", got)
	}
}
