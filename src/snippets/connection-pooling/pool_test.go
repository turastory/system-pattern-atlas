package connectionpooling

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// countingDriver is a stand-in database driver that counts the connections it opens.
type countingDriver struct{ opened atomic.Int64 }

func (d *countingDriver) Open(string) (driver.Conn, error) {
	d.opened.Add(1)
	return fakeConn{}, nil
}

type fakeConn struct{}

func (fakeConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (fakeConn) Close() error                        { return nil }
func (fakeConn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

var registered sync.Map

func open(t *testing.T) (*sql.DB, *countingDriver) {
	t.Helper()
	d := &countingDriver{}
	name := "counting-" + t.Name()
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

func TestReusesConnectionsUpToMaxOpenConns(t *testing.T) {
	db, d := open(t)
	cfg := Config{MaxOpenConns: 5, MaxIdleConns: 5, AcquireTimeout: time.Second}
	Configure(db, cfg)
	var wg sync.WaitGroup
	for range 50 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for range 20 {
				err := WithConn(context.Background(), db, cfg, func(context.Context, *sql.Conn) error {
					time.Sleep(100 * time.Microsecond)
					return nil
				})
				if err != nil {
					t.Error(err)
				}
			}
		}()
	}
	wg.Wait()
	if got := d.opened.Load(); got != 5 {
		t.Fatalf("opened %d connections for 1000 uses, want 5", got)
	}
	if db.Stats().WaitCount == 0 {
		t.Fatal("want callers that waited for a connection")
	}
}

func TestWaitEndsAtAcquireTimeout(t *testing.T) {
	db, _ := open(t)
	cfg := Config{MaxOpenConns: 1, MaxIdleConns: 1, AcquireTimeout: 30 * time.Millisecond}
	Configure(db, cfg)
	held := make(chan struct{})
	release := make(chan struct{})
	go WithConn(context.Background(), db, cfg, func(context.Context, *sql.Conn) error {
		close(held)
		<-release
		return nil
	})
	<-held
	start := time.Now()
	err := WithConn(context.Background(), db, cfg, func(context.Context, *sql.Conn) error { return nil })
	if !errors.Is(err, ErrAcquireTimeout) {
		t.Fatalf("err = %v, want ErrAcquireTimeout", err)
	}
	if waited := time.Since(start); waited < 30*time.Millisecond {
		t.Fatalf("gave up after %v, before AcquireTimeout", waited)
	}
	close(release)
	if err := WithConn(context.Background(), db, cfg, func(context.Context, *sql.Conn) error { return nil }); err != nil {
		t.Fatalf("after release: %v", err)
	}
}

func TestSizeByLittlesLaw(t *testing.T) {
	// The recorded run: 150 requests per second holding a connection about 22.8 ms.
	if got := Size(150, 22800*time.Microsecond); got != 4 {
		t.Fatalf("Size = %d, want 4", got)
	}
	if got := Size(300, 23500*time.Microsecond); got != 8 {
		t.Fatalf("Size = %d, want 8", got)
	}
}
