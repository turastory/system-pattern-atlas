// Package retry is a retry helper that keeps retries from multiplying load on a failing
// dependency:
//   - At most MaxAttempts attempts per call, the first one included (gRPC retryPolicy's meaning).
//   - Capped exponential backoff with full jitter: the n-th retry waits
//     random(0, min(InitialBackoff * BackoffMultiplier^(n-1), MaxBackoff)).
//     ("Full Jitter" in the AWS Architecture Blog. gRPC's own retry instead multiplies
//     that cap by random(0.8, 1.2).)
//   - A retry budget with the rules of gRPC retryThrottling (gRFC A6, grpc-go's retryThrottler):
//     tokens start at MaxTokens; every failed attempt takes 1 token (never below 0), every
//     successful call adds TokenRatio (never above MaxTokens). A retry is allowed only while
//     the tokens left after taking one are above MaxTokens / 2.
//
// Use one Throttle per downstream service and share it across all calls to that service.
package retry

import (
	"context"
	"math"
	"math/rand/v2"
	"sync"
	"time"
)

type Policy struct {
	MaxAttempts       int // including the first; 1 means no retry
	InitialBackoff    time.Duration
	MaxBackoff        time.Duration
	BackoffMultiplier float64
}

// Throttle is a retry budget shared by all calls to one downstream service.
type Throttle struct {
	mu         sync.Mutex
	maxTokens  float64
	tokenRatio float64
	tokens     float64
}

// NewThrottle starts with a full bucket. Like gRPC, tokenRatio decimals beyond 3 are ignored.
func NewThrottle(maxTokens int, tokenRatio float64) *Throttle {
	return &Throttle{
		maxTokens:  float64(maxTokens),
		tokenRatio: math.Floor(tokenRatio*1000) / 1000,
		tokens:     float64(maxTokens),
	}
}

func (t *Throttle) Tokens() float64 {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.tokens
}

// RecordSuccess records a successful call.
func (t *Throttle) RecordSuccess() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.tokens = min(t.maxTokens, t.tokens+t.tokenRatio)
}

// RecordFailure records a failed attempt and reports whether a retry is still allowed.
func (t *Throttle) RecordFailure() bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.tokens = max(0, t.tokens-1)
	return t.tokens > t.maxTokens/2
}

// BackoffDelay is the full-jitter delay before retry number retry (1 for the first retry).
// random returns a number in [0, 1).
func BackoffDelay(retry int, p Policy, random func() float64) time.Duration {
	capped := min(float64(p.InitialBackoff)*math.Pow(p.BackoffMultiplier, float64(retry-1)), float64(p.MaxBackoff))
	return time.Duration(random() * capped)
}

// Do runs fn, retrying errors isRetryable accepts within the policy and the budget.
// Pass a nil throttle for no budget. It stops early when ctx is done.
func Do(ctx context.Context, p Policy, throttle *Throttle, isRetryable func(error) bool, fn func(context.Context) error) error {
	for attempt := 1; ; attempt++ {
		err := fn(ctx)
		if err == nil {
			if throttle != nil {
				throttle.RecordSuccess()
			}
			return nil
		}
		if !isRetryable(err) {
			return err
		}
		// Like grpc-go, the failure takes a token even when it was the last attempt.
		if throttle != nil && !throttle.RecordFailure() {
			return err
		}
		if attempt >= p.MaxAttempts {
			return err
		}
		timer := time.NewTimer(BackoffDelay(attempt, p, rand.Float64))
		select {
		case <-ctx.Done():
			timer.Stop()
			return err
		case <-timer.C:
		}
	}
}
