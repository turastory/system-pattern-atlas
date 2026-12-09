package notimeout

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// dependency answers /ok at once and holds /hang until release is closed or the caller leaves.
type dependency struct {
	*httptest.Server
	release chan struct{}
	stop    sync.Once
	hanging atomic.Int64
}

func newDependency(t *testing.T) *dependency {
	d := &dependency{release: make(chan struct{})}
	d.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/hang" {
			d.hanging.Add(1)
			defer d.hanging.Add(-1)
			select {
			case <-d.release:
			case <-r.Context().Done():
			}
		}
	}))
	t.Cleanup(func() {
		d.unblock()
		d.Close()
	})
	return d
}

func (d *dependency) unblock() { d.stop.Do(func() { close(d.release) }) }

// waitFor polls cond; the tests wait on counts, never on how long something took.
func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	for deadline := time.Now().Add(10 * time.Second); time.Now().Before(deadline); time.Sleep(time.Millisecond) {
		if cond() {
			return
		}
	}
	t.Fatalf("timed out waiting for %s", what)
}

// urls: every fifth request goes to /hang.
func urls(base string, n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = base + "/ok"
		if i%5 == 4 {
			out[i] = base + "/hang"
		}
	}
	return out
}

func TestPoolWithoutTimeoutStopsWhenEveryWorkerWaits(t *testing.T) {
	d := newDependency(t)
	p := &Pool{Client: NewClient(0), Workers: 4}
	done := make(chan struct{})
	go func() { p.Run(context.Background(), urls(d.URL, 100)); close(done) }()
	waitFor(t, "four hung workers", func() bool { return d.hanging.Load() == 4 })
	// Jobs 0 to 19 were taken: 16 answered, 4 hung on /hang; jobs 20 to 99 never started.
	if got := p.Snapshot(); got != (Report{Started: 20, OK: 16, InFlight: 4}) {
		t.Fatalf("snapshot: %+v", got)
	}
	d.unblock()
	<-done
	if got := p.Snapshot(); got.OK != 100 {
		t.Fatalf("after release every request ends: %+v", got)
	}
}

func TestClientTimeoutFreesTheWorkers(t *testing.T) {
	d := newDependency(t)
	p := &Pool{Client: NewClient(100 * time.Millisecond), Workers: 4}
	p.Run(context.Background(), urls(d.URL, 100))
	if got := p.Snapshot(); got != (Report{Started: 100, OK: 80, TimedOut: 20}) {
		t.Fatalf("snapshot: %+v", got)
	}
	waitFor(t, "the dependency to see the callers leave", func() bool { return d.hanging.Load() == 0 })
}

func TestContextDeadlineFreesTheWorkers(t *testing.T) {
	d := newDependency(t)
	p := &Pool{Client: NewClient(0), Workers: 4, PerRequest: 100 * time.Millisecond}
	p.Run(context.Background(), urls(d.URL, 100))
	if got := p.Snapshot(); got != (Report{Started: 100, OK: 80, TimedOut: 20}) {
		t.Fatalf("snapshot: %+v", got)
	}
}

func TestDefaultClientHasNoTimeout(t *testing.T) {
	if http.DefaultClient.Timeout != 0 || (&http.Client{}).Timeout != 0 {
		t.Fatal("the net/http defaults changed")
	}
}

func TestIsTimeout(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 0)
	defer cancel()
	<-ctx.Done()
	if !IsTimeout(ctx.Err()) || IsTimeout(context.Canceled) || IsTimeout(fmt.Errorf("refused")) {
		t.Fatal("IsTimeout")
	}
}
