package stampede

import (
	"context"
	"fmt"
	"math"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// slowOrigin counts calls and answers after the test closes release.
type slowOrigin struct {
	calls   atomic.Int32
	release chan struct{}
}

func (o *slowOrigin) load(context.Context) (string, error) {
	n := o.calls.Add(1)
	<-o.release
	return fmt.Sprintf("v%d", n), nil
}

// crowd starts n concurrent reads, waits until the origin has seen minCalls calls and the reads
// have had time to reach the cache, then releases the origin.
func crowd(t *testing.T, c *Cache[string], o *slowOrigin, n int, minCalls int32) []string {
	t.Helper()
	values := make([]string, n)
	var wg sync.WaitGroup
	for i := range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			v, err := c.Get(context.Background(), "home", o.load)
			if err != nil {
				t.Error(err)
			}
			values[i] = v
		}()
	}
	for deadline := time.Now().Add(2 * time.Second); o.calls.Load() < minCalls; time.Sleep(time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatalf("origin saw %d calls, want %d", o.calls.Load(), minCalls)
		}
	}
	time.Sleep(50 * time.Millisecond)
	close(o.release)
	wg.Wait()
	return values
}

func TestEveryMissGoesToTheOriginWithoutLock(t *testing.T) {
	o := &slowOrigin{release: make(chan struct{})}
	crowd(t, New[string](Policy{}, time.Minute), o, 50, 50)
	if got := o.calls.Load(); got != 50 {
		t.Fatalf("origin calls = %d, want 50", got)
	}
}

func TestLockLoadsOnce(t *testing.T) {
	o := &slowOrigin{release: make(chan struct{})}
	values := crowd(t, New[string](Policy{Lock: true}, time.Minute), o, 50, 1)
	if got := o.calls.Load(); got != 1 {
		t.Fatalf("origin calls = %d, want 1", got)
	}
	for _, v := range values {
		if v != "v1" {
			t.Fatalf("waiter got %q, want v1", v)
		}
	}
}

func TestServeStaleAnswersAtOnceAndUpdatesOnce(t *testing.T) {
	now := time.Unix(0, 0)
	var mu sync.Mutex
	c := New[string](Policy{ServeStale: true}, time.Minute)
	c.now = func() time.Time { mu.Lock(); defer mu.Unlock(); return now }

	warm := &slowOrigin{release: make(chan struct{})}
	close(warm.release)
	if _, err := c.Get(context.Background(), "home", warm.load); err != nil {
		t.Fatal(err)
	}
	mu.Lock()
	now = now.Add(time.Minute)
	mu.Unlock()

	o := &slowOrigin{release: make(chan struct{})}
	for range 50 {
		v, _ := c.Get(context.Background(), "home", o.load) // returns without waiting
		if v != "v1" {
			t.Fatalf("got %q, want the stale v1", v)
		}
	}
	close(o.release)
	// Wait for the background update to store its value.
	for deadline := time.Now().Add(time.Second); ; time.Sleep(time.Millisecond) {
		c.mu.Lock()
		pending := len(c.loads)
		c.mu.Unlock()
		if pending == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("background update did not finish")
		}
	}
	if got := o.calls.Load(); got != 1 {
		t.Fatalf("background updates = %d, want 1", got)
	}
}

func TestRecomputeEarlyRule(t *testing.T) {
	expiry := time.Unix(10, 0)
	now := time.Unix(9, 0)
	delta := 500 * time.Millisecond
	cases := []struct {
		beta, random float64
		want         bool
	}{
		{1, 0, false},                  // gap 0
		{1, 1 - math.Exp(-2), true},    // gap 1 s
		{1, 1 - math.Exp(-1.9), false}, // gap 0.95 s
		{2, 1 - math.Exp(-1), true},    // gap 1 s
		{0, 0.999999, false},           // off
	}
	for _, tc := range cases {
		if got := RecomputeEarly(now, expiry, delta, tc.beta, tc.random); got != tc.want {
			t.Errorf("beta %v random %v: got %v, want %v", tc.beta, tc.random, got, tc.want)
		}
	}
}
