package darklaunch

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func answer(price float64, at int) Answer {
	return Answer{Status: 200, Body: map[string]any{"item": "7", "price": price, "at": at}}
}

func TestPrimaryAnswersWithoutWaitingForTheCandidate(t *testing.T) {
	release := make(chan struct{})
	results := make(chan Result, 1)
	s := &Shadow{
		Candidate: func(ctx context.Context, _ *http.Request) (Answer, error) {
			<-release
			return answer(10, 2), nil
		},
		Ignore:  []string{"at"},
		Timeout: time.Second,
		Report:  func(r Result) { results <- r },
	}
	start := time.Now()
	got, err := s.Serve(context.Background(), httptest.NewRequest("GET", "/price?item=7", nil),
		func(context.Context, *http.Request) (Answer, error) { return answer(10, 1), nil })
	if err != nil || got.Body["at"] != 1 {
		t.Fatalf("want the primary's answer, got %v %v", got, err)
	}
	if time.Since(start) > 50*time.Millisecond {
		t.Fatal("the user waited for the candidate")
	}
	close(release)
	if r := <-results; !r.IsMatch {
		t.Fatalf("same price, different timestamp: want a match, got %+v", r)
	}
}

func TestMismatchTimeoutAndNoise(t *testing.T) {
	if Same(answer(10, 1), answer(10, 2), nil) {
		t.Fatal("without Ignore the timestamp makes every answer differ")
	}
	if Same(answer(10, 1), answer(11, 1), []string{"at"}) {
		t.Fatal("a different price is a mismatch")
	}
	results := make(chan Result, 1)
	s := &Shadow{
		Candidate: func(ctx context.Context, _ *http.Request) (Answer, error) {
			<-ctx.Done()
			return Answer{}, ctx.Err()
		},
		Timeout: 20 * time.Millisecond,
		Report:  func(r Result) { results <- r },
	}
	_, _ = s.Serve(context.Background(), httptest.NewRequest("GET", "/price", nil),
		func(context.Context, *http.Request) (Answer, error) { return answer(10, 1), nil })
	if r := <-results; r.IsMatch || !errors.Is(r.Err, context.DeadlineExceeded) {
		t.Fatalf("want a timed out mismatch, got %+v", r)
	}
}

func TestWritesAreNeverCopiedAndExtraCopiesAreDropped(t *testing.T) {
	var mu sync.Mutex
	calls := 0
	block := make(chan struct{})
	s := &Shadow{
		Candidate: func(ctx context.Context, _ *http.Request) (Answer, error) {
			mu.Lock()
			calls++
			mu.Unlock()
			<-block
			return answer(10, 1), nil
		},
		Timeout:     time.Second,
		MaxInFlight: 2,
	}
	ok := func(context.Context, *http.Request) (Answer, error) { return answer(10, 1), nil }
	_, _ = s.Serve(context.Background(), httptest.NewRequest("POST", "/charge", nil), ok)
	for range 5 {
		_, _ = s.Serve(context.Background(), httptest.NewRequest("GET", "/price", nil), ok)
	}
	time.Sleep(20 * time.Millisecond)
	close(block)
	mu.Lock()
	defer mu.Unlock()
	if calls != 2 || s.Dropped.Load() != 3 {
		t.Fatalf("want 2 copies and 3 dropped, got %d and %d", calls, s.Dropped.Load())
	}
}
