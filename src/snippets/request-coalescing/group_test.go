package requestcoalescing

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// burst starts n callers of key at once and waits for all of them.
func burst(g *Group[string], n int, fn func(context.Context) (string, error)) (joined int, errs int) {
	var wg sync.WaitGroup
	var mu sync.Mutex
	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, j, err := g.Do(context.Background(), "item", fn)
			mu.Lock()
			defer mu.Unlock()
			if j {
				joined++
			}
			if err != nil {
				errs++
			}
		}()
	}
	wg.Wait()
	return joined, errs
}

func TestBurstMakesOneCall(t *testing.T) {
	var g Group[string]
	var calls atomic.Int32
	release := make(chan struct{})
	fn := func(context.Context) (string, error) {
		calls.Add(1)
		<-release
		return "v1", nil
	}
	go func() {
		time.Sleep(50 * time.Millisecond)
		close(release)
	}()
	joined, errs := burst(&g, 50, fn)
	if calls.Load() != 1 || joined != 49 || errs != 0 {
		t.Fatalf("calls=%d joined=%d errs=%d, want 1, 49, 0", calls.Load(), joined, errs)
	}
	// Nothing is cached: the next call runs fn again.
	if _, j, _ := g.Do(context.Background(), "item", func(context.Context) (string, error) { return "v2", nil }); j {
		t.Fatal("a call after the burst joined a finished call")
	}
}

func TestErrorIsSharedByEveryWaiter(t *testing.T) {
	var g Group[string]
	release := make(chan struct{})
	go func() {
		time.Sleep(50 * time.Millisecond)
		close(release)
	}()
	_, errs := burst(&g, 20, func(context.Context) (string, error) {
		<-release
		return "", errors.New("origin 500")
	})
	if errs != 20 {
		t.Fatalf("errs=%d, want all 20 callers to get the one error", errs)
	}
}

func TestCallerStopsWaitingOnItsOwnDeadline(t *testing.T) {
	var g Group[string]
	release := make(chan struct{})
	var cancelled atomic.Bool
	fn := func(ctx context.Context) (string, error) {
		<-release
		cancelled.Store(ctx.Err() != nil)
		return "v1", nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	if _, _, err := g.Do(ctx, "item", fn); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err=%v, want the caller's deadline", err)
	}
	// The call keeps running for a caller without a deadline.
	done := make(chan string)
	go func() {
		v, _, _ := g.Do(context.Background(), "item", fn)
		done <- v
	}()
	time.Sleep(10 * time.Millisecond)
	close(release)
	if v := <-done; v != "v1" || cancelled.Load() {
		t.Fatalf("v=%q cancelled=%v, want v1 from the uncancelled call", v, cancelled.Load())
	}
}

func TestMaxAgeStartsAFreshCall(t *testing.T) {
	var offset atomic.Int64 // ms since the start
	advance := func(ms int64) { offset.Add(ms) }
	g := Group[string]{
		MaxAge: 500 * time.Millisecond,
		Now:    func() time.Time { return time.UnixMilli(offset.Load()) },
	}
	slow := make(chan struct{})
	var calls atomic.Int32
	fn := func(context.Context) (string, error) {
		if calls.Add(1) == 1 {
			<-slow
		}
		return "v", nil
	}
	go func() { _, _, _ = g.Do(context.Background(), "item", fn) }()
	time.Sleep(10 * time.Millisecond)

	advance(400)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	if _, j, _ := g.Do(ctx, "item", fn); !j {
		t.Fatal("a caller within MaxAge did not join")
	}
	advance(200)
	if _, j, err := g.Do(context.Background(), "item", fn); j || err != nil {
		t.Fatalf("joined=%v err=%v, want a fresh call past MaxAge", j, err)
	}
	close(slow)
	if calls.Load() != 2 {
		t.Fatalf("calls=%d, want 2", calls.Load())
	}
}

func TestPanicBecomesAnError(t *testing.T) {
	var g Group[string]
	_, _, err := g.Do(context.Background(), "item", func(context.Context) (string, error) { panic("boom") })
	if err == nil {
		t.Fatal("want an error from a panicking fn")
	}
}
