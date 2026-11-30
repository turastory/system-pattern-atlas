package retry

import (
	"context"
	"errors"
	"testing"
	"time"
)

var cfg = Config{MaxAttempts: 3, WaitDuration: time.Millisecond, Timeout: time.Second}

func TestDecide(t *testing.T) {
	cases := []struct {
		name       string
		failure    Failure
		attempts   int
		elapsed    time.Duration
		idempotent bool
		retry      bool
		reason     StopReason
	}{
		{"503 on idempotent request", Unavailable, 1, 0, true, true, ""},
		{"connect failure on POST", ConnectFailure, 1, 0, false, true, ""},
		{"timeout on POST", TimedOut, 1, 0, false, false, NotIdempotent},
		{"503 on POST", Unavailable, 1, 0, false, false, NotIdempotent},
		{"4xx", ClientError, 1, 0, true, false, NotRetryable},
		{"open breaker", BreakerOpen, 1, 0, true, false, StoppedByBreaker},
		{"attempts used up", Unavailable, 3, 0, true, false, AttemptsExhausted},
		{"retry would start at the deadline", Unavailable, 1, 999 * time.Millisecond, true, false, BudgetExhausted},
	}
	for _, c := range cases {
		retry, reason := Decide(c.failure, c.attempts, c.elapsed, c.idempotent, cfg)
		if retry != c.retry || reason != c.reason {
			t.Errorf("%s: got (%v, %q), want (%v, %q)", c.name, retry, reason, c.retry, c.reason)
		}
	}
}

func TestDoRetriesUntilSuccess(t *testing.T) {
	var seen []int
	got, err := Do(context.Background(), cfg, true, func(_ context.Context, attempt int) (string, error) {
		seen = append(seen, attempt)
		if attempt < 3 {
			return "", &AttemptError{Unavailable, errors.New("503")}
		}
		return "ok", nil
	})
	if err != nil || got != "ok" || len(seen) != 3 {
		t.Fatalf("got %q, %v after %v", got, err, seen)
	}
}

func TestDoStopsAtMaxAttempts(t *testing.T) {
	calls := 0
	_, err := Do(context.Background(), cfg, true, func(context.Context, int) (int, error) {
		calls++
		return 0, &AttemptError{ConnectFailure, errors.New("refused")}
	})
	var giveUp *GiveUpError
	if !errors.As(err, &giveUp) || giveUp.Reason != AttemptsExhausted || calls != 3 {
		t.Fatalf("err = %v, calls = %d", err, calls)
	}
}

func TestDoDoesNotResendPossiblyAppliedPost(t *testing.T) {
	calls := 0
	_, err := Do(context.Background(), cfg, false, func(context.Context, int) (int, error) {
		calls++
		return 0, &AttemptError{TimedOut, context.DeadlineExceeded}
	})
	var giveUp *GiveUpError
	if !errors.As(err, &giveUp) || giveUp.Reason != NotIdempotent || calls != 1 {
		t.Fatalf("err = %v, calls = %d", err, calls)
	}
}

func TestDoTreatsUnknownErrorsAsNotRetryable(t *testing.T) {
	calls := 0
	_, err := Do(context.Background(), cfg, true, func(context.Context, int) (int, error) {
		calls++
		return 0, errors.New("bug")
	})
	var giveUp *GiveUpError
	if !errors.As(err, &giveUp) || giveUp.Reason != NotRetryable || calls != 1 {
		t.Fatalf("err = %v, calls = %d", err, calls)
	}
}

func TestDoStopsWhenTheBudgetRunsOut(t *testing.T) {
	short := Config{MaxAttempts: 10, WaitDuration: 5 * time.Millisecond, Timeout: 30 * time.Millisecond}
	_, err := Do(context.Background(), short, true, func(ctx context.Context, _ int) (int, error) {
		<-ctx.Done() // every attempt hangs until the whole call's deadline
		return 0, &AttemptError{TimedOut, ctx.Err()}
	})
	var giveUp *GiveUpError
	if !errors.As(err, &giveUp) || giveUp.Reason != BudgetExhausted || giveUp.Attempts != 1 {
		t.Fatalf("err = %v", err)
	}
}
