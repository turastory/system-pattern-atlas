package budget

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestTokenThrottleAllows49RetriesFromAFullBucketOf100(t *testing.T) {
	throttle := NewTokenThrottle(100, 0.1)
	allowed := 0
	for range 60 {
		if throttle.OnFailure(true) {
			allowed++
		}
	}
	if allowed != 49 || throttle.Tokens() != 40 {
		t.Fatalf("allowed = %d, tokens = %v; want 49, 40", allowed, throttle.Tokens())
	}
}

func TestTokenThrottleRefillsWithSuccesses(t *testing.T) {
	throttle := NewTokenThrottle(10, 0.1)
	for range 5 {
		throttle.OnFailure(true) // 10 -> 5, at the threshold
	}
	if throttle.OnFailure(true) { // 4
		t.Fatal("retry allowed at or below maxTokens/2")
	}
	for range 30 {
		throttle.OnSuccess() // about 7
	}
	if !throttle.OnFailure(true) { // about 6, above 5
		t.Fatalf("retry refused with tokens %v", throttle.Tokens())
	}
}

func TestTokenThrottleTakesATokenForTheLastAttempt(t *testing.T) {
	throttle := NewTokenThrottle(10, 0.1)
	if throttle.OnFailure(false) || throttle.Tokens() != 9 {
		t.Fatalf("tokens = %v, want 9 and no retry", throttle.Tokens())
	}
}

func TestRatioBudgetReserveAndRatio(t *testing.T) {
	now := time.Unix(0, 0)
	clock := func() time.Time { return now }
	if got := NewRatioBudget(10*time.Second, 10, 0.2, clock).RetriesAvailable(); got != 100 {
		t.Fatalf("Finagle default reserve = %d, want 100", got)
	}
	b := NewRatioBudget(10*time.Second, 0, 0.2, clock)
	for range 10 {
		b.OnCall()
	}
	got := []bool{b.OnFailure(true), b.OnFailure(true), b.OnFailure(true)}
	if got[0] != true || got[1] != true || got[2] != false {
		t.Fatalf("10 calls at 20%% should allow 2 retries, got %v", got)
	}
}

func TestRatioBudgetForgetsAfterTTL(t *testing.T) {
	now := time.Unix(0, 0)
	b := NewRatioBudget(10*time.Second, 0, 0.5, func() time.Time { return now })
	for range 10 {
		b.OnCall()
	}
	now = now.Add(9999 * time.Millisecond)
	if got := b.RetriesAvailable(); got != 5 {
		t.Fatalf("before ttl: %d, want 5", got)
	}
	now = now.Add(time.Millisecond)
	if got := b.RetriesAvailable(); got != 0 {
		t.Fatalf("after ttl: %d, want 0", got)
	}
}

func TestDoStopsWhenTheBudgetRefuses(t *testing.T) {
	throttle := NewTokenThrottle(4, 0.1)
	unavailable := errors.New("unavailable")
	attempts := 0
	err := Do(context.Background(), throttle, 5, func(int) time.Duration { return 0 },
		func(error) bool { return true },
		func(context.Context) error { attempts++; return unavailable })
	// 4 -> 3 (retry), 3 -> 2 (not above 2).
	if !errors.Is(err, unavailable) || attempts != 2 {
		t.Fatalf("err = %v, attempts = %d, want 2", err, attempts)
	}
}

func TestDoLeavesTheBudgetAloneForNonRetryableErrors(t *testing.T) {
	throttle := NewTokenThrottle(10, 0.1)
	_ = Do(context.Background(), throttle, 3, func(int) time.Duration { return 0 },
		func(error) bool { return false },
		func(context.Context) error { return errors.New("invalid") })
	if throttle.Tokens() != 10 {
		t.Fatalf("tokens = %v, want 10", throttle.Tokens())
	}
}
