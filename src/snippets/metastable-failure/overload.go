// Package overload holds two ways to weaken the feedback loop that keeps a metastable failure
// going:
//   - Codel is folly's overload detector (folly/executors/Codel.cpp), which adapts CoDel to
//     request queues. Once per Interval it decides whether the server is overloaded: the
//     smallest queueing delay of the last interval was above TargetDelay. While overloaded, a
//     request that waited more than 2 x TargetDelay is dropped instead of served. The first
//     request of each interval starts the new minimum and is never dropped.
//   - RetryBudget is Envoy's retry budget (circuit_breakers.thresholds.retry_budget): a retry may
//     start while the retries in flight are below
//     max(floor(BudgetPercent / 100 * active requests), MinRetryConcurrency).
package overload

import (
	"errors"
	"math"
	"sync"
	"time"
)

type CodelOptions struct {
	TargetDelay time.Duration // folly flag codel_target_delay, default 5ms
	Interval    time.Duration // folly flag codel_interval, default 100ms
}

var FollyCodelDefaults = CodelOptions{TargetDelay: 5 * time.Millisecond, Interval: 100 * time.Millisecond}

type Codel struct {
	mu           sync.Mutex
	options      CodelOptions
	minDelay     time.Duration
	intervalEnd  time.Time
	resetDelay   bool
	isOverloaded bool
}

func NewCodel(options CodelOptions, now time.Time) (*Codel, error) {
	if options.Interval <= options.TargetDelay || options.TargetDelay <= 0 {
		return nil, errors.New("codel needs 0 < TargetDelay < Interval")
	}
	return &Codel{options: options, intervalEnd: now, resetDelay: true}, nil
}

// ShouldDrop feeds one request's queueing delay, taken when the request leaves the queue.
// True means drop the request instead of serving it.
func (c *Codel) ShouldDrop(delay time.Duration, now time.Time) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if now.After(c.intervalEnd) && !c.resetDelay {
		c.resetDelay = true
		c.intervalEnd = now.Add(c.options.Interval)
		c.isOverloaded = c.minDelay > c.options.TargetDelay
	}
	if c.resetDelay {
		c.resetDelay = false
		c.minDelay = delay
		return false
	}
	if delay < c.minDelay {
		c.minDelay = delay
	}
	return c.isOverloaded && delay > 2*c.options.TargetDelay
}

type RetryBudget struct {
	BudgetPercent       float64 // budget_percent, Envoy default 20
	MinRetryConcurrency int     // min_retry_concurrency, Envoy default 3
}

var EnvoyRetryBudgetDefaults = RetryBudget{BudgetPercent: 20, MinRetryConcurrency: 3}

// Limit is the number of retries allowed in flight for this many active plus pending requests.
func (b RetryBudget) Limit(activeRequests int) int {
	return max(int(math.Floor(b.BudgetPercent/100*float64(activeRequests))), b.MinRetryConcurrency)
}

// CanRetry reports whether one more retry may start now.
func (b RetryBudget) CanRetry(activeRequests, activeRetries int) bool {
	return activeRetries < b.Limit(activeRequests)
}
