// Package retry decides whether a failed attempt is retried, with the same rules as retry.ts:
//   - MaxAttempts counts every attempt, the first one included (Resilience4j and gRPC meaning).
//   - A request whose connection never completed may always be resent. After a 503 or a
//     timeout the server may have applied it, so only an idempotent request is resent
//     (RFC 9110: a client SHOULD NOT automatically retry a non-idempotent request).
//   - A 4xx or a call rejected by an open circuit breaker is never retried.
//   - Timeout is the budget for the whole call. Do runs every attempt under one context
//     deadline and does not start a retry that could only begin at or after it.
//   - The wait before a retry is fixed (WaitDuration); growing it is exponential backoff.
package retry

import (
	"context"
	"errors"
	"fmt"
	"time"
)

type Config struct {
	MaxAttempts  int           // Resilience4j maxAttempts: attempts including the first
	WaitDuration time.Duration // Resilience4j waitDuration: fixed wait before each retry
	Timeout      time.Duration // budget for the whole call; 0 means none
}

type Failure int

const (
	ConnectFailure Failure = iota // never reached the server
	Unavailable                   // 503: may have been applied
	TimedOut                      // no answer in time: may have been applied
	ClientError                   // 4xx: the same request gets the same answer
	BreakerOpen                   // rejected by a circuit breaker without being sent
)

// AttemptError tells Do which kind of failure an attempt ended with.
type AttemptError struct {
	Failure Failure
	Err     error
}

func (e *AttemptError) Error() string {
	return fmt.Sprintf("attempt failed (%d): %v", e.Failure, e.Err)
}
func (e *AttemptError) Unwrap() error { return e.Err }

type StopReason string

const (
	NotRetryable      StopReason = "not-retryable"
	NotIdempotent     StopReason = "not-idempotent"
	StoppedByBreaker  StopReason = "breaker-open"
	AttemptsExhausted StopReason = "attempts-exhausted"
	BudgetExhausted   StopReason = "budget-exhausted"
)

// GiveUpError is returned when Do stops retrying. It wraps the last attempt's error.
type GiveUpError struct {
	Reason   StopReason
	Attempts int
	Err      error
}

func (e *GiveUpError) Error() string {
	return fmt.Sprintf("gave up after %d attempt(s): %s: %v", e.Attempts, e.Reason, e.Err)
}
func (e *GiveUpError) Unwrap() error { return e.Err }

// Decide returns whether to retry after a failed attempt, or why not.
// attempts counts the attempts made so far; elapsed is the time since the call started.
func Decide(f Failure, attempts int, elapsed time.Duration, idempotent bool, cfg Config) (retry bool, reason StopReason) {
	switch {
	case f == ClientError:
		return false, NotRetryable
	case f == BreakerOpen:
		return false, StoppedByBreaker
	case (f == Unavailable || f == TimedOut) && !idempotent:
		return false, NotIdempotent
	case attempts >= cfg.MaxAttempts:
		return false, AttemptsExhausted
	case cfg.Timeout > 0 && elapsed+cfg.WaitDuration >= cfg.Timeout:
		return false, BudgetExhausted
	}
	return true, ""
}

// Do runs send until it succeeds or Decide says stop. send receives a context that ends with
// the whole call's budget; give each attempt its own shorter timeout inside send.
// Errors that are not an *AttemptError are treated as ClientError and not retried.
func Do[T any](ctx context.Context, cfg Config, idempotent bool, send func(ctx context.Context, attempt int) (T, error)) (T, error) {
	var zero T
	start := time.Now()
	if cfg.Timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, cfg.Timeout)
		defer cancel()
	}
	for attempts := 1; ; attempts++ {
		result, err := send(ctx, attempts)
		if err == nil {
			return result, nil
		}
		if ctx.Err() != nil {
			return zero, &GiveUpError{BudgetExhausted, attempts, err}
		}
		failure := ClientError
		var attemptErr *AttemptError
		if errors.As(err, &attemptErr) {
			failure = attemptErr.Failure
		}
		if retry, reason := Decide(failure, attempts, time.Since(start), idempotent, cfg); !retry {
			return zero, &GiveUpError{reason, attempts, err}
		}
		select {
		case <-time.After(cfg.WaitDuration):
		case <-ctx.Done():
			return zero, &GiveUpError{BudgetExhausted, attempts, err}
		}
	}
}
