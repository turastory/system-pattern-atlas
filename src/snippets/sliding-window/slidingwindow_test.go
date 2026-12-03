package slidingwindow

import (
	"testing"
	"time"
)

// t0 is on a whole minute, so fixed windows start at t0.
var t0 = time.Unix(1_700_000_040, 0)

func at(ms int) time.Time { return t0.Add(time.Duration(ms) * time.Millisecond) }

func burst(l Limiter, ms, n int) int {
	passed := 0
	for i := 0; i < n; i++ {
		if ok, _ := l.Allow(at(ms)); ok {
			passed++
		}
	}
	return passed
}

func TestLogNeverPassesMoreThanTheLimitInAWindow(t *testing.T) {
	l := &Log{Limit: 10, Window: time.Second}
	if got := burst(l, 990, 12); got != 10 {
		t.Fatalf("first burst passed %d, want 10", got)
	}
	if got := burst(l, 1000, 12); got != 0 {
		t.Fatalf("burst across the boundary passed %d, want 0", got)
	}
	if got := burst(l, 1990, 12); got != 10 {
		t.Fatalf("burst a window later passed %d, want 10", got)
	}
}

func TestLogSaysWhenTheOldestEntryLeaves(t *testing.T) {
	l := &Log{Limit: 10, Window: time.Second}
	for i := 0; i < 10; i++ {
		l.Allow(at(i * 50))
	}
	ok, wait := l.Allow(at(600))
	if ok || wait != 400*time.Millisecond {
		t.Fatalf("got %v %v, want false 400ms", ok, wait)
	}
	if ok, _ := l.Allow(at(1000)); !ok {
		t.Fatal("request after the wait was refused")
	}
}

func TestCounterWeightsThePreviousWindow(t *testing.T) {
	// Cloudflare's example: 42 in the previous minute, 18 in a minute that started 15 s ago.
	c := &Counter{Limit: 100, Window: time.Minute}
	for i := 0; i < 42; i++ {
		c.Allow(at(i * 1000))
	}
	for i := 0; i < 18; i++ {
		c.Allow(at(60_000 + i*100))
	}
	if got := c.Estimate(at(75_000)); got != 49.5 {
		t.Fatalf("estimate %v, want 49.5", got)
	}
}

func TestCounterOverAdmitsWhenThePreviousWindowEndedInABurst(t *testing.T) {
	c := &Counter{Limit: 10, Window: time.Second}
	if got := burst(c, 950, 10); got != 10 {
		t.Fatalf("first burst passed %d, want 10", got)
	}
	// Estimate 10 x 0.7 = 7 at 1300 ms, so 3 more pass while all 10 are under 1 s old.
	if got := burst(c, 1300, 10); got != 3 {
		t.Fatalf("second burst passed %d, want 3", got)
	}
}

func TestKeyedCountsEachKeyOnItsOwn(t *testing.T) {
	k := NewKeyed(func() Limiter { return &Log{Limit: 2, Window: time.Second} })
	for i := 0; i < 2; i++ {
		if ok, _ := k.Allow("a", at(0)); !ok {
			t.Fatal("key a refused within its limit")
		}
	}
	if ok, _ := k.Allow("a", at(0)); ok {
		t.Fatal("key a passed over its limit")
	}
	if ok, _ := k.Allow("b", at(0)); !ok {
		t.Fatal("key b refused because of key a")
	}
}
