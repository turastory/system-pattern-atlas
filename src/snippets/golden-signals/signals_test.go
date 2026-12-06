package goldensignals

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

type record struct {
	status  int
	outcome string
	seconds float64
}

type recorder struct{ got []record }

func (r *recorder) Record(status int, outcome string, seconds float64) {
	r.got = append(r.got, record{status, outcome, seconds})
}

func TestInstrumentKeepsFailedLatencyApart(t *testing.T) {
	rec := &recorder{}
	clock := time.Unix(0, 0)
	now := func() time.Time { return clock }
	h := Instrument(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Has("fail") {
			// A lost backend connection fails at once.
			clock = clock.Add(time.Millisecond)
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		clock = clock.Add(20 * time.Millisecond)
		_, _ = w.Write([]byte("ok"))
	}), rec, now)

	for _, target := range []string{"/", "/?fail", "/"} {
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, target, nil))
	}

	want := []record{{200, "ok", 0.02}, {500, "error", 0.001}, {200, "ok", 0.02}}
	if len(rec.got) != len(want) {
		t.Fatalf("got %v, want %v", rec.got, want)
	}
	for i := range want {
		if rec.got[i] != want[i] {
			t.Errorf("record %d = %v, want %v", i, rec.got[i], want[i])
		}
	}
}

func TestOutcomeCountsOnly5xxAsErrors(t *testing.T) {
	for status, want := range map[int]string{200: "ok", 404: "ok", 429: "ok", 500: "error", 503: "error"} {
		if got := Outcome(status); got != want {
			t.Errorf("Outcome(%d) = %q, want %q", status, got, want)
		}
	}
}

func TestPoolQueuesBeyondSizeAndCountsBusyTime(t *testing.T) {
	var mu sync.Mutex
	clock := time.Unix(0, 0)
	now := func() time.Time {
		mu.Lock()
		defer mu.Unlock()
		return clock
	}
	p := NewPool(2, now)
	release := make(chan struct{})
	started := make(chan struct{}, 3)
	var wg sync.WaitGroup
	for range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = p.Do(context.Background(), func() {
				started <- struct{}{}
				<-release
			})
		}()
	}
	<-started
	<-started
	deadline := time.Now().Add(2 * time.Second)
	for p.Queued() != 1 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if p.InUse() != 2 || p.Queued() != 1 {
		t.Fatalf("in use %d, queued %d; want 2 and 1", p.InUse(), p.Queued())
	}
	mu.Lock()
	clock = clock.Add(time.Second)
	mu.Unlock()
	if got := p.BusySeconds(); got != 2 {
		t.Errorf("busy seconds while running = %v, want 2", got)
	}
	close(release)
	wg.Wait()
	if got := p.BusySeconds(); got != 2 {
		t.Errorf("busy seconds after = %v, want 2 (the third ran in no clock time)", got)
	}
	if p.InUse() != 0 || p.Queued() != 0 {
		t.Errorf("in use %d, queued %d after; want 0", p.InUse(), p.Queued())
	}
}

func TestPoolGivesUpWhenTheContextEnds(t *testing.T) {
	p := NewPool(1, time.Now)
	hold := make(chan struct{})
	go func() { _ = p.Do(context.Background(), func() { <-hold }) }()
	for p.InUse() != 1 {
		time.Sleep(time.Millisecond)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Millisecond)
	defer cancel()
	ran := false
	if err := p.Do(ctx, func() { ran = true }); err == nil || ran {
		t.Errorf("Do = %v, ran %v; want the context error and no run", err, ran)
	}
	if p.Queued() != 0 {
		t.Errorf("queued %d, want 0", p.Queued())
	}
	close(hold)
}
