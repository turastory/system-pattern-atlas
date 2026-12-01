package pool

import (
	"context"
	"errors"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func newPool() *Pool {
	return New(Config{PoolName: "app", MaximumPoolSize: 2, ConnectionTimeout: 100 * time.Millisecond})
}

func TestGetTimesOutWhenEveryConnectionIsHeld(t *testing.T) {
	p := newPool()
	p.Get(context.Background())
	p.Get(context.Background())
	start := time.Now()
	_, err := p.Get(context.Background())
	if !errors.Is(err, ErrTimeout) {
		t.Fatalf("want ErrTimeout, got %v", err)
	}
	if waited := time.Since(start); waited < 100*time.Millisecond {
		t.Fatalf("returned after %v, before connectionTimeout", waited)
	}
	if !strings.Contains(err.Error(), "(total=2, active=2, idle=0, waiting=0)") {
		t.Fatalf("unexpected message: %v", err)
	}
}

func TestPutHandsTheConnectionToTheLongestWaiter(t *testing.T) {
	p := New(Config{PoolName: "app", MaximumPoolSize: 1, ConnectionTimeout: time.Second})
	held, _ := p.Get(context.Background())
	got := make(chan string, 2)
	for i, name := range []string{"first", "second"} {
		go func() {
			c, err := p.Get(context.Background())
			if err == nil {
				got <- name
				time.Sleep(20 * time.Millisecond)
				p.Put(c)
			}
		}()
		// Let this goroutine start waiting before the next one.
		for _, waiting := p.Stats(); waiting < i+1; _, waiting = p.Stats() {
			time.Sleep(time.Millisecond)
		}
	}
	p.Put(held)
	if first, second := <-got, <-got; first != "first" || second != "second" {
		t.Fatalf("served %s then %s", first, second)
	}
}

func TestWaitEndsWithTheContext(t *testing.T) {
	p := New(Config{PoolName: "app", MaximumPoolSize: 1, ConnectionTimeout: time.Second})
	p.Get(context.Background())
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	if _, err := p.Get(ctx); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("want context.DeadlineExceeded, got %v", err)
	}
	if _, waiting := p.Stats(); waiting != 0 {
		t.Fatalf("a waiter was left behind: %d", waiting)
	}
}

func TestLeakIsReportedOnceAndTheConnectionStaysOut(t *testing.T) {
	p := New(Config{
		PoolName: "app", MaximumPoolSize: 1,
		ConnectionTimeout: 50 * time.Millisecond, LeakDetectionThreshold: 30 * time.Millisecond,
	})
	var reports atomic.Int32
	p.OnLeak = func(*Conn, time.Duration) { reports.Add(1) }
	p.Get(context.Background()) // never given back
	time.Sleep(60 * time.Millisecond)
	if n := reports.Load(); n != 1 {
		t.Fatalf("want 1 leak report, got %d", n)
	}
	if _, err := p.Get(context.Background()); !errors.Is(err, ErrTimeout) {
		t.Fatalf("a reported leak must not free the connection, got %v", err)
	}
}

func TestPutBeforeTheThresholdReportsNothing(t *testing.T) {
	p := New(Config{
		PoolName: "app", MaximumPoolSize: 1,
		ConnectionTimeout: 50 * time.Millisecond, LeakDetectionThreshold: 30 * time.Millisecond,
	})
	var reports atomic.Int32
	p.OnLeak = func(*Conn, time.Duration) { reports.Add(1) }
	c, _ := p.Get(context.Background())
	p.Put(c)
	time.Sleep(50 * time.Millisecond)
	if n := reports.Load(); n != 0 {
		t.Fatalf("want no leak report, got %d", n)
	}
}
