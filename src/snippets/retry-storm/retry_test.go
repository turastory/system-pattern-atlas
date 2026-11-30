package retry

import (
	"context"
	"errors"
	"testing"
	"time"
)

var errUnavailable = errors.New("unavailable")

func isRetryable(err error) bool { return errors.Is(err, errUnavailable) }

var policy = Policy{
	MaxAttempts:       4,
	InitialBackoff:    time.Millisecond,
	MaxBackoff:        4 * time.Millisecond,
	BackoffMultiplier: 2,
}

func TestBackoffDelayCapsAndJitters(t *testing.T) {
	top := func() float64 { return 1 }
	for retry, want := range map[int]time.Duration{1: time.Millisecond, 2: 2 * time.Millisecond, 3: 4 * time.Millisecond, 6: 4 * time.Millisecond} {
		if got := BackoffDelay(retry, policy, top); got != want {
			t.Errorf("BackoffDelay(%d) = %v, want %v", retry, got, want)
		}
	}
	if got := BackoffDelay(3, policy, func() float64 { return 0 }); got != 0 {
		t.Errorf("full jitter can wait 0, got %v", got)
	}
}

func TestThrottleAllowsRetriesAboveHalf(t *testing.T) {
	th := NewThrottle(10, 0.1)
	var allowed []bool
	for range 6 {
		allowed = append(allowed, th.RecordFailure())
	}
	want := []bool{true, true, true, true, false, false}
	for i := range want {
		if allowed[i] != want[i] {
			t.Fatalf("allowed = %v, want %v", allowed, want)
		}
	}
	for range 3 {
		th.RecordSuccess()
	}
	if got := th.Tokens(); got < 4.29 || got > 4.31 {
		t.Fatalf("tokens = %v, want 4.3", got)
	}
}

func TestThrottleTruncatesRatioAndClamps(t *testing.T) {
	th := NewThrottle(2, 0.5466)
	for range 5 {
		th.RecordFailure()
	}
	if th.Tokens() != 0 {
		t.Fatalf("tokens = %v, want 0", th.Tokens())
	}
	th.RecordSuccess()
	if got := th.Tokens(); got < 0.5459 || got > 0.5461 {
		t.Fatalf("tokens = %v, want 0.546", got)
	}
	for range 100 {
		th.RecordSuccess()
	}
	if th.Tokens() != 2 {
		t.Fatalf("tokens = %v, want capped at 2", th.Tokens())
	}
}

func TestDoRetriesUntilSuccess(t *testing.T) {
	calls := 0
	err := Do(context.Background(), policy, nil, isRetryable, func(context.Context) error {
		calls++
		if calls < 3 {
			return errUnavailable
		}
		return nil
	})
	if err != nil || calls != 3 {
		t.Fatalf("err = %v, calls = %d; want nil, 3", err, calls)
	}
}

func TestDoStopsAtMaxAttemptsAndOnOtherErrors(t *testing.T) {
	calls := 0
	err := Do(context.Background(), policy, nil, isRetryable, func(context.Context) error {
		calls++
		return errUnavailable
	})
	if !errors.Is(err, errUnavailable) || calls != 4 {
		t.Fatalf("err = %v, calls = %d; want unavailable, 4", err, calls)
	}
	calls = 0
	invalid := errors.New("invalid argument")
	err = Do(context.Background(), policy, nil, isRetryable, func(context.Context) error {
		calls++
		return invalid
	})
	if !errors.Is(err, invalid) || calls != 1 {
		t.Fatalf("err = %v, calls = %d; want invalid argument, 1", err, calls)
	}
}

func TestDoStopsWhenBudgetIsSpent(t *testing.T) {
	th := NewThrottle(4, 0.1)
	calls := 0
	fail := func(context.Context) error {
		calls++
		return errUnavailable
	}
	_ = Do(context.Background(), policy, th, isRetryable, fail)
	if calls != 2 { // tokens 4 -> 3 (retry) -> 2 (not above 2: stop)
		t.Fatalf("calls = %d, want 2", calls)
	}
	_ = Do(context.Background(), policy, th, isRetryable, fail)
	if calls != 3 {
		t.Fatalf("calls = %d, want 3 (no retry once the budget is spent)", calls)
	}
}
