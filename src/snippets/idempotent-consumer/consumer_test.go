package consumer

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"
)

// fakeDB is a tiny in-memory database behind a database/sql driver. It understands only the
// statements in processed_messages.sql. A transaction works on a copy that COMMIT keeps.
type state struct {
	processed map[string]time.Time
	balance   map[string]int64
	version   map[string]int64
}

func (s state) clone() state {
	c := state{map[string]time.Time{}, map[string]int64{}, map[string]int64{}}
	for k, v := range s.processed {
		c.processed[k] = v
	}
	for k, v := range s.balance {
		c.balance[k] = v
	}
	for k, v := range s.version {
		c.version[k] = v
	}
	return c
}

type fakeDB struct {
	committed   state
	afterCommit func() error // returning an error stands for a crash right after COMMIT
}

func newFakeDB() (*fakeDB, *sql.DB) {
	f := &fakeDB{committed: state{map[string]time.Time{}, map[string]int64{}, map[string]int64{}}}
	db := sql.OpenDB(f)
	db.SetMaxOpenConns(1)
	return f, db
}

func (f *fakeDB) Connect(context.Context) (driver.Conn, error) { return &fakeConn{db: f}, nil }
func (f *fakeDB) Driver() driver.Driver                        { return nil }

type fakeConn struct {
	db *fakeDB
	tx *state
}

func (c *fakeConn) Prepare(q string) (driver.Stmt, error) { return &fakeStmt{c: c, q: q}, nil }
func (c *fakeConn) Close() error                          { return nil }
func (c *fakeConn) Begin() (driver.Tx, error) {
	s := c.db.committed.clone()
	c.tx = &s
	return c, nil
}
func (c *fakeConn) Commit() error {
	c.db.committed, c.tx = *c.tx, nil
	if c.db.afterCommit != nil {
		return c.db.afterCommit()
	}
	return nil
}
func (c *fakeConn) Rollback() error { c.tx = nil; return nil }

type fakeStmt struct {
	c *fakeConn
	q string
}

func (s *fakeStmt) Close() error                              { return nil }
func (s *fakeStmt) NumInput() int                             { return -1 }
func (s *fakeStmt) Query([]driver.Value) (driver.Rows, error) { return nil, errors.New("no queries") }

func (s *fakeStmt) Exec(args []driver.Value) (driver.Result, error) {
	st := &s.c.db.committed
	if s.c.tx != nil {
		st = s.c.tx
	}
	q := strings.Join(strings.Fields(s.q), " ")
	switch {
	case strings.HasPrefix(q, "INSERT INTO processed_messages"):
		key := args[0].(string) + "/" + args[1].(string)
		if _, ok := st.processed[key]; ok {
			return driver.RowsAffected(0), nil
		}
		st.processed[key] = time.Now()
		return driver.RowsAffected(1), nil
	case strings.HasPrefix(q, "UPDATE accounts SET balance_cents = balance_cents +"):
		st.balance[args[0].(string)] += args[1].(int64)
		return driver.RowsAffected(1), nil
	case strings.HasPrefix(q, "UPDATE accounts SET balance_cents = $2, version = $3"):
		id, v := args[0].(string), args[2].(int64)
		if st.version[id] >= v {
			return driver.RowsAffected(0), nil
		}
		st.balance[id], st.version[id] = args[1].(int64), v
		return driver.RowsAffected(1), nil
	case strings.HasPrefix(q, "DELETE FROM processed_messages"):
		var ms int64
		if _, err := fmt.Sscanf(args[0].(string), "%d milliseconds", &ms); err != nil {
			return nil, err
		}
		n := int64(0)
		for k, at := range st.processed {
			if time.Since(at) > time.Duration(ms)*time.Millisecond {
				delete(st.processed, k)
				n++
			}
		}
		return driver.RowsAffected(n), nil
	}
	return nil, errors.New("fake: unexpected statement " + q)
}

// partition hands out messages from the committed offset; restart rewinds to it.
type partition struct {
	msgs                          []Message
	committed, position, delivers int
}

type delivery struct {
	p      *partition
	offset int
}

func (d delivery) Message() Message { return d.p.msgs[d.offset] }
func (d delivery) Ack(context.Context) error {
	d.p.committed = d.offset + 1
	return nil
}

func (p *partition) Next(context.Context) (Delivery, bool, error) {
	if p.position >= len(p.msgs) {
		return nil, false, nil
	}
	p.position++
	p.delivers++
	return delivery{p, p.position - 1}, true, nil
}

var errCrash = errors.New("crash after commit")

var msgs = []Message{
	{ID: "m-1", AccountID: "a-1", AmountCents: 100, BalanceCents: 100, Version: 1},
	{ID: "m-2", AccountID: "a-1", AmountCents: 50, BalanceCents: 150, Version: 2},
	{ID: "m-3", AccountID: "a-1", AmountCents: 30, BalanceCents: 180, Version: 3},
}

// runWithCrash consumes everything, dying once right after the COMMIT that handles crashOn.
func runWithCrash(t *testing.T, f *fakeDB, handle func(context.Context, Message) (bool, error), crashOn string) *partition {
	t.Helper()
	p := &partition{msgs: msgs}
	current, pending := "", crashOn
	f.afterCommit = func() error {
		if current == pending {
			pending = ""
			return errCrash
		}
		return nil
	}
	ctx := context.Background()
	for {
		err := Consume(ctx, p, func(ctx context.Context, m Message) (bool, error) {
			current = m.ID
			return handle(ctx, m)
		})
		if err == nil {
			return p
		}
		if !errors.Is(err, errCrash) {
			t.Fatal(err)
		}
		p.position = p.committed // restart from the committed offset
	}
}

func TestWithoutRecordTheRedeliveryIsAppliedTwice(t *testing.T) {
	f, db := newFakeDB()
	plain := func(ctx context.Context, m Message) (bool, error) {
		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			return false, err
		}
		defer tx.Rollback()
		if err := CreditPoints(ctx, tx, m); err != nil {
			return false, err
		}
		return true, tx.Commit()
	}
	p := runWithCrash(t, f, plain, "m-2")
	if p.delivers != 4 || f.committed.balance["a-1"] != 230 {
		t.Fatalf("deliveries=%d balance=%d, want 4 and 230", p.delivers, f.committed.balance["a-1"])
	}
}

func TestProcessOnceSkipsTheRedelivery(t *testing.T) {
	f, db := newFakeDB()
	once := func(ctx context.Context, m Message) (bool, error) {
		return ProcessOnce(ctx, db, "points", m, CreditPoints)
	}
	p := runWithCrash(t, f, once, "m-2")
	if p.delivers != 4 || f.committed.balance["a-1"] != 180 {
		t.Fatalf("deliveries=%d balance=%d, want 4 and 180", p.delivers, f.committed.balance["a-1"])
	}
	if len(f.committed.processed) != 3 {
		t.Fatalf("processed = %v", f.committed.processed)
	}
}

func TestApplySnapshotNeedsNoRecord(t *testing.T) {
	f, db := newFakeDB()
	p := runWithCrash(t, f, func(ctx context.Context, m Message) (bool, error) {
		return ApplySnapshot(ctx, db, m)
	}, "never")
	if p.delivers != 3 || f.committed.balance["a-1"] != 180 {
		t.Fatalf("deliveries=%d balance=%d", p.delivers, f.committed.balance["a-1"])
	}
	for _, m := range []Message{msgs[1], msgs[0]} { // a repeat and an older event
		if applied, err := ApplySnapshot(context.Background(), db, m); err != nil || applied {
			t.Fatalf("%s applied=%v err=%v, want ignored", m.ID, applied, err)
		}
	}
	if f.committed.balance["a-1"] != 180 || len(f.committed.processed) != 0 {
		t.Fatal("the stale event changed the account")
	}
}

func TestPurge(t *testing.T) {
	f, db := newFakeDB()
	if _, err := ProcessOnce(context.Background(), db, "points", msgs[0], CreditPoints); err != nil {
		t.Fatal(err)
	}
	f.committed.processed["points/m-1"] = time.Now().Add(-8 * 24 * time.Hour)
	if n, err := Purge(context.Background(), db, 7*24*time.Hour); err != nil || n != 1 {
		t.Fatalf("purged %d, err %v", n, err)
	}
	if applied, _ := ProcessOnce(context.Background(), db, "points", msgs[0], CreditPoints); !applied {
		t.Fatal("after the purge the copy is applied again")
	}
}
