package ratelimit

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

var epoch = time.Unix(0, 0)

func at(ms int) time.Time { return epoch.Add(time.Duration(ms) * time.Millisecond) }

func burst(l Limiter, now time.Time, n int) int {
	allowed := 0
	for range n {
		if ok, _ := l.Allow(now); ok {
			allowed++
		}
	}
	return allowed
}

var bucketCfg = TokenBucketConfig{MaxTokens: 10, TokensPerFill: 10, FillInterval: time.Second}

func TestTokenBucketStartsFullThenRefillsContinuously(t *testing.T) {
	b := NewTokenBucket(bucketCfg, at(0))
	if got := burst(b, at(0), 15); got != 10 {
		t.Fatalf("first burst allowed %d, want 10", got)
	}
	ok, wait := b.Allow(at(30))
	if ok || wait != 70*time.Millisecond {
		t.Fatalf("Allow at 30ms = %v, %v; want false, 70ms", ok, wait)
	}
	if got := burst(b, at(100), 2); got != 1 {
		t.Fatalf("after 100ms allowed %d, want 1", got)
	}
}

func TestSlidingWindowMatchesCloudflareExample(t *testing.T) {
	w := &SlidingWindow{Limit: 50, Window: time.Minute}
	burst(w, at(0), 42)
	burst(w, at(75_000), 18) // 42 * 45/60 + 18 = 49.5 after these
	if ok, _ := w.Allow(at(75_000)); ok {
		t.Fatal("allowed a request that takes the estimate to 50.5")
	}
}

func TestSlidingWindowHasNoBoundaryBurst(t *testing.T) {
	w := &SlidingWindow{Limit: 10, Window: time.Second}
	if got := burst(w, at(990), 10) + burst(w, at(1000), 10); got != 10 {
		t.Fatalf("allowed %d around the boundary, want 10", got)
	}
	_, wait := w.Allow(at(1000))
	if wait != 100*time.Millisecond {
		t.Fatalf("retry after %v, want 100ms", wait)
	}
}

func TestMiddlewareAnswers429WithRetryAfterPerClient(t *testing.T) {
	now := at(0)
	p := NewPerClient(func(t time.Time) Limiter { return NewTokenBucket(bucketCfg, t) }, func() time.Time { return now })
	h := Middleware(p, func(r *http.Request) string { return r.Header.Get("X-Api-Key") },
		http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))

	send := func(key string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("GET", "/", nil)
		req.Header.Set("X-Api-Key", key)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}
	for range 10 {
		send("a")
	}
	rec := send("a")
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "1" {
		t.Fatalf("11th request: %d, Retry-After %q; want 429, 1", rec.Code, rec.Header().Get("Retry-After"))
	}
	if send("b").Code != http.StatusOK {
		t.Fatal("client b was limited by client a's requests")
	}
}
