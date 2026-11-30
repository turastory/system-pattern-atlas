package outbox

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

// fakeDB is a tiny in-memory database behind a database/sql driver. It understands only the
// statements this package sends, keeps each transaction's writes until COMMIT, and can fail
// one statement to stand for a crash or an error.
type fakeDB struct {
	mu        sync.Mutex
	orders    map[string]bool
	outbox    []fakeRow
	processed map[string]bool
	failOn    string // a statement prefix that fails once
}

type fakeRow struct {
	msg  Message
	sent bool
}

func newFakeDB() (*fakeDB, *sql.DB) {
	f := &fakeDB{orders: map[string]bool{}, processed: map[string]bool{}}
	db := sql.OpenDB(f)
	db.SetMaxOpenConns(1)
	return f, db
}

func (f *fakeDB) Connect(context.Context) (driver.Conn, error) { return &fakeConn{db: f}, nil }
func (f *fakeDB) Driver() driver.Driver                        { return nil }

type fakeConn struct {
	db      *fakeDB
	pending []func() // writes of the open transaction
	inTx    bool
}

func (c *fakeConn) Prepare(query string) (driver.Stmt, error) { return &fakeStmt{c: c, q: query}, nil }
func (c *fakeConn) Close() error                              { return nil }
func (c *fakeConn) Begin() (driver.Tx, error) {
	c.inTx, c.pending = true, nil
	return c, nil
}
func (c *fakeConn) Commit() error {
	c.db.mu.Lock()
	defer c.db.mu.Unlock()
	for _, write := range c.pending {
		write()
	}
	c.inTx, c.pending = false, nil
	return nil
}
func (c *fakeConn) Rollback() error {
	c.inTx, c.pending = false, nil
	return nil
}

type fakeStmt struct {
	c *fakeConn
	q string
}

func (s *fakeStmt) Close() error  { return nil }
func (s *fakeStmt) NumInput() int { return -1 }

func (s *fakeStmt) Exec(args []driver.Value) (driver.Result, error) {
	f := s.c.db
	q := strings.TrimSpace(s.q)
	if f.failOn != "" && strings.HasPrefix(q, f.failOn) {
		f.failOn = ""
		return nil, errors.New("connection lost")
	}
	var write func()
	rows := int64(1)
	switch {
	case strings.HasPrefix(q, "INSERT INTO orders"):
		id := args[0].(string)
		write = func() { f.orders[id] = true }
	case strings.HasPrefix(q, "INSERT INTO outbox"):
		m := Message{ID: args[0].(string), AggregateType: args[1].(string), AggregateID: args[2].(string),
			Type: args[3].(string), Payload: args[4].([]byte)}
		write = func() { f.outbox = append(f.outbox, fakeRow{msg: m}) }
	case strings.HasPrefix(q, "UPDATE outbox SET sent_at"):
		id := args[0].(string)
		write = func() {
			for i := range f.outbox {
				if f.outbox[i].msg.ID == id {
					f.outbox[i].sent = true
				}
			}
		}
	case strings.HasPrefix(q, "INSERT INTO processed_messages"):
		id := args[0].(string)
		f.mu.Lock()
		if f.processed[id] {
			rows = 0
		}
		f.mu.Unlock()
		write = func() { f.processed[id] = true }
	default:
		return nil, errors.New("fake: unexpected statement " + q)
	}
	if s.c.inTx {
		s.c.pending = append(s.c.pending, write)
	} else {
		f.mu.Lock()
		write()
		f.mu.Unlock()
	}
	return driver.RowsAffected(rows), nil
}

func (s *fakeStmt) Query([]driver.Value) (driver.Rows, error) {
	f := s.c.db
	f.mu.Lock()
	defer f.mu.Unlock()
	var out [][]driver.Value
	for _, r := range f.outbox {
		if !r.sent {
			m := r.msg
			out = append(out, []driver.Value{m.ID, m.AggregateType, m.AggregateID, m.Type, m.Payload})
		}
	}
	return &fakeRows{rows: out}, nil
}

type fakeRows struct{ rows [][]driver.Value }

func (r *fakeRows) Columns() []string {
	return []string{"id", "aggregatetype", "aggregateid", "type", "payload"}
}
func (r *fakeRows) Close() error { return nil }
func (r *fakeRows) Next(dest []driver.Value) error {
	if len(r.rows) == 0 {
		return io.EOF
	}
	copy(dest, r.rows[0])
	r.rows = r.rows[1:]
	return nil
}

// recordingPublisher stores what the broker acknowledged and can fail once.
type recordingPublisher struct {
	topics, keys []string
	ids          []string
	failNext     bool
}

func (p *recordingPublisher) Publish(_ context.Context, topic, key string, m Message) error {
	if p.failNext {
		p.failNext = false
		return errors.New("broker unavailable")
	}
	p.topics, p.keys, p.ids = append(p.topics, topic), append(p.keys, key), append(p.ids, m.ID)
	return nil
}

// crashAfterMark stands for a relay that dies after publishing, before it marks the row sent.
type crashAfterMark struct {
	Store
	crashed bool
}

func (s *crashAfterMark) MarkSent(ctx context.Context, id string) error {
	if !s.crashed {
		s.crashed = true
		return errors.New("relay crashed")
	}
	return s.Store.MarkSent(ctx, id)
}

var order = Order{ID: "o-1", CustomerID: "c-7", TotalCents: 4200}

func TestPlaceOrderCommitsBothRows(t *testing.T) {
	f, db := newFakeDB()
	msg, err := PlaceOrder(context.Background(), db, order, "m-1")
	if err != nil {
		t.Fatal(err)
	}
	if !f.orders["o-1"] || len(f.outbox) != 1 || f.outbox[0].msg.ID != "m-1" {
		t.Fatalf("orders=%v outbox=%v, want both rows", f.orders, f.outbox)
	}
	if msg.Topic() != "outbox.event.order" || msg.AggregateID != "o-1" {
		t.Fatalf("message = %+v", msg)
	}
}

func TestPlaceOrderRollsBackBothRows(t *testing.T) {
	f, db := newFakeDB()
	f.failOn = "INSERT INTO outbox"
	if _, err := PlaceOrder(context.Background(), db, order, "m-1"); err == nil {
		t.Fatal("want an error")
	}
	if len(f.orders) != 0 || len(f.outbox) != 0 {
		t.Fatalf("orders=%v outbox=%v, want neither row", f.orders, f.outbox)
	}
}

func TestRelayPublishesThenMarksSent(t *testing.T) {
	f, db := newFakeDB()
	ctx := context.Background()
	PlaceOrder(ctx, db, order, "m-1")
	pub := &recordingPublisher{}
	n, err := RelayOnce(ctx, SQLStore{DB: db}, pub, 100)
	if err != nil || n != 1 {
		t.Fatalf("n=%d err=%v", n, err)
	}
	if pub.topics[0] != "outbox.event.order" || pub.keys[0] != "o-1" || !f.outbox[0].sent {
		t.Fatalf("topics=%v keys=%v sent=%v", pub.topics, pub.keys, f.outbox[0].sent)
	}
	if n, _ := RelayOnce(ctx, SQLStore{DB: db}, pub, 100); n != 0 {
		t.Fatalf("second pass sent %d, want 0", n)
	}
}

func TestRelayCrashBeforeMarkSentPublishesAgain(t *testing.T) {
	_, db := newFakeDB()
	ctx := context.Background()
	PlaceOrder(ctx, db, order, "m-1")
	pub := &recordingPublisher{}
	store := &crashAfterMark{Store: SQLStore{DB: db}}
	if _, err := RelayOnce(ctx, store, pub, 100); err == nil {
		t.Fatal("want the crash")
	}
	RelayOnce(ctx, store, pub, 100) // the restarted relay
	if strings.Join(pub.ids, ",") != "m-1,m-1" {
		t.Fatalf("published %v, want the same message twice", pub.ids)
	}
}

func TestRelayStopsAtFirstFailedPublish(t *testing.T) {
	_, db := newFakeDB()
	ctx := context.Background()
	PlaceOrder(ctx, db, order, "m-1")
	PlaceOrder(ctx, db, Order{ID: "o-2"}, "m-2")
	pub := &recordingPublisher{failNext: true}
	if n, err := RelayOnce(ctx, SQLStore{DB: db}, pub, 100); err == nil || n != 0 {
		t.Fatalf("n=%d err=%v, want a failure before anything was sent", n, err)
	}
	RelayOnce(ctx, SQLStore{DB: db}, pub, 100)
	if strings.Join(pub.ids, ",") != "m-1,m-2" {
		t.Fatalf("published %v, want m-1 before m-2", pub.ids)
	}
}

func TestHandleOnceSkipsDuplicates(t *testing.T) {
	_, db := newFakeDB()
	ctx := context.Background()
	msg := Message{ID: "m-1"}
	applied := 0
	apply := func(*sql.Tx, Message) error { applied++; return nil }
	for i := 0; i < 2; i++ {
		if _, err := HandleOnce(ctx, db, msg, apply); err != nil {
			t.Fatal(err)
		}
	}
	if applied != 1 {
		t.Fatalf("applied %d times, want 1", applied)
	}
}

func TestHandleOnceRecordsNothingWhenApplyFails(t *testing.T) {
	f, db := newFakeDB()
	ctx := context.Background()
	msg := Message{ID: "m-1"}
	if _, err := HandleOnce(ctx, db, msg, func(*sql.Tx, Message) error { return errors.New("timeout") }); err == nil {
		t.Fatal("want the apply error")
	}
	if f.processed["m-1"] {
		t.Fatal("the id was recorded although the effect rolled back")
	}
	ok, err := HandleOnce(ctx, db, msg, func(*sql.Tx, Message) error { return nil })
	if !ok || err != nil {
		t.Fatalf("redelivered copy: ok=%v err=%v, want applied", ok, err)
	}
}
