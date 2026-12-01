// Package budget has two retry budgets behind one interface, the same as budget.ts.
//
// TokenThrottle follows gRPC retryThrottling (gRFC A6, grpc-go's retryThrottler): tokens start
// at MaxTokens; every failed attempt with a retryable status takes 1 token (never below 0), even
// the last attempt of a call; every successful call adds TokenRatio (never above MaxTokens).
// A retry may go out only while tokens > MaxTokens/2. A grpc-go client gets this from its
// service config and needs no code; use this for calls that don't go through gRPC.
//
// RatioBudget follows Finagle's RetryBudget: every call deposits, every retry withdraws
// 1/PercentCanRetry deposits' worth, both expire after about TTL, and a reserve of
// MinRetriesPerSec*TTL retries is always there.
//
// Make one budget per downstream service and share it across all calls to that service.
package budget

import (
	"context"
	"math"
	"sync"
	"time"
)

// Budget decides whether a failed attempt may be retried.
type Budget interface {
	// OnCall records a call's first attempt.
	OnCall()
	// OnSuccess records a successful attempt.
	OnSuccess()
	// OnFailure records a retryable failure and reports whether to retry. attemptsLeft says
	// whether the retry policy would retry.
	OnFailure(attemptsLeft bool) bool
}

// TokenThrottle is gRPC retryThrottling.
type TokenThrottle struct {
	mu         sync.Mutex
	maxTokens  float64
	tokenRatio float64
	tokens     float64
}

// NewTokenThrottle starts with a full bucket. tokenRatio decimals beyond 3 are dropped as gRFC A6
// says; grpc-go v1.85.0 keeps them, so write at most 3.
func NewTokenThrottle(maxTokens int, tokenRatio float64) *TokenThrottle {
	return &TokenThrottle{
		maxTokens:  float64(maxTokens),
		tokenRatio: math.Floor(tokenRatio*1000) / 1000,
		tokens:     float64(maxTokens),
	}
}

func (t *TokenThrottle) Tokens() float64 {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.tokens
}

func (t *TokenThrottle) OnCall() {}

func (t *TokenThrottle) OnSuccess() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.tokens = min(t.maxTokens, t.tokens+t.tokenRatio)
}

func (t *TokenThrottle) OnFailure(attemptsLeft bool) bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.tokens = max(0, t.tokens-1)
	return attemptsLeft && t.tokens > t.maxTokens/2
}

const (
	scale  = 1000
	slices = 10
)

// RatioBudget is Finagle's RetryBudget.
type RatioBudget struct {
	mu         sync.Mutex
	now        func() time.Time
	deposit    int64
	withdrawal int64
	reserve    int64
	slice      time.Duration
	sums       [slices]int64
	starts     [slices]int64 // slice start in slice units, to detect stale slots
}

// NewRatioBudget returns a budget that allows about percentCanRetry retries per call over ttl
// (1 to 60 s), plus minRetriesPerSec. Finagle's default is (10s, 10, 0.2). now may be nil.
func NewRatioBudget(ttl time.Duration, minRetriesPerSec int, percentCanRetry float64, now func() time.Time) *RatioBudget {
	if now == nil {
		now = time.Now
	}
	b := &RatioBudget{now: now, slice: ttl / slices, deposit: scale, withdrawal: 1}
	if percentCanRetry == 0 {
		b.deposit = 0
	} else {
		b.withdrawal = int64(scale / percentCanRetry)
	}
	b.reserve = int64(minRetriesPerSec) * int64(ttl/time.Second) * b.withdrawal
	for i := range b.starts {
		b.starts[i] = math.MinInt64
	}
	return b
}

// slot returns the index of the current slice, clearing it if it holds an expired slice.
func (b *RatioBudget) slot() int {
	unit := b.now().UnixNano() / int64(b.slice)
	i := int(unit % slices)
	if b.starts[i] != unit {
		b.starts[i], b.sums[i] = unit, 0
	}
	return i
}

func (b *RatioBudget) count() int64 {
	unit := b.now().UnixNano() / int64(b.slice)
	total := b.reserve
	for i, start := range b.starts {
		if start > unit-slices {
			total += b.sums[i]
		}
	}
	return total
}

// RetriesAvailable is how many retries the budget allows right now.
func (b *RatioBudget) RetriesAvailable() int64 {
	b.mu.Lock()
	defer b.mu.Unlock()
	return max(0, b.count()/b.withdrawal)
}

func (b *RatioBudget) OnCall() {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.sums[b.slot()] += b.deposit
}

func (b *RatioBudget) OnSuccess() {}

func (b *RatioBudget) OnFailure(attemptsLeft bool) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	if !attemptsLeft || b.count() < b.withdrawal {
		return false
	}
	b.sums[b.slot()] -= b.withdrawal
	return true
}

// Do runs call until it succeeds, returns an error retryable rejects, uses up maxAttempts
// (the first attempt included), the budget refuses a retry, or ctx ends. delay gives the wait
// before retry n (1 = first); pass backoff with jitter there.
func Do(ctx context.Context, b Budget, maxAttempts int, delay func(n int) time.Duration, retryable func(error) bool, call func(context.Context) error) error {
	b.OnCall()
	for attempt := 1; ; attempt++ {
		err := call(ctx)
		if err == nil {
			b.OnSuccess()
			return nil
		}
		if !retryable(err) || !b.OnFailure(attempt < maxAttempts) {
			return err
		}
		timer := time.NewTimer(delay(attempt))
		select {
		case <-timer.C:
		case <-ctx.Done():
			timer.Stop()
			return err
		}
	}
}
