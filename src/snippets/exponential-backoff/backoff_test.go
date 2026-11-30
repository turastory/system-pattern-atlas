package backoff

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"
)

var policy = Policy{
	MaxAttempts:       5,
	InitialBackoff:    100 * time.Millisecond,
	MaxBackoff:        500 * time.Millisecond,
	BackoffMultiplier: 2,
}

func TestCurveDoublesUpToMaxBackoff(t *testing.T) {
	want := []time.Duration{100 * time.Millisecond, 200 * time.Millisecond, 400 * time.Millisecond, 500 * time.Millisecond}
	if got := Curve(policy); !slices.Equal(got, want) {
		t.Fatalf("Curve = %v, want %v", got, want)
	}
	fixed := policy
	fixed.BackoffMultiplier = 1
	if got := Curve(fixed); got[3] != 100*time.Millisecond {
		t.Fatalf("multiplier 1 should keep the wait fixed, got %v", got)
	}
}

func TestDelayAppliesGRPCJitter(t *testing.T) {
	if got := Delay(1, policy, func() float64 { return 0 }); got != 80*time.Millisecond {
		t.Errorf("lowest first wait = %v, want 80ms", got)
	}
	if got := Delay(4, policy, func() float64 { return 0.5 }); got != 500*time.Millisecond {
		t.Errorf("middle of the jitter = %v, want 500ms", got)
	}
}

func TestDoStopsAtMaxAttempts(t *testing.T) {
	fast := Policy{MaxAttempts: 4, InitialBackoff: time.Millisecond, MaxBackoff: 2 * time.Millisecond, BackoffMultiplier: 2}
	unavailable := errors.New("unavailable")
	calls := 0
	err := Do(context.Background(), fast, func(err error) bool { return errors.Is(err, unavailable) },
		func(context.Context) error { calls++; return unavailable })
	if !errors.Is(err, unavailable) || calls != 4 {
		t.Fatalf("err = %v, calls = %d", err, calls)
	}
}

func TestDoReturnsNonRetryableErrorsAtOnce(t *testing.T) {
	invalid := errors.New("invalid argument")
	calls := 0
	err := Do(context.Background(), policy, func(error) bool { return false },
		func(context.Context) error { calls++; return invalid })
	if !errors.Is(err, invalid) || calls != 1 {
		t.Fatalf("err = %v, calls = %d", err, calls)
	}
}

func TestDoStopsWaitingWhenTheContextEnds(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	start := time.Now()
	err := Do(ctx, policy, func(error) bool { return true }, func(context.Context) error { return errors.New("unavailable") })
	if err == nil || time.Since(start) > 70*time.Millisecond {
		t.Fatalf("err = %v after %v; the 80ms+ wait should be cut at 20ms", err, time.Since(start))
	}
}
