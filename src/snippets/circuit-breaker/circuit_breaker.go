// Package circuitbreaker is a count-based circuit breaker with the same rules as
// Resilience4j's COUNT_BASED window (slow-call tracking left out):
//   - CLOSED: record the last SlidingWindowSize outcomes. Once at least
//     min(MinimumNumberOfCalls, SlidingWindowSize) are recorded and the failure rate is
//     equal to or above FailureRateThreshold, open.
//   - OPEN: reject every call. The first call after WaitDurationInOpenState moves to HALF_OPEN.
//   - HALF_OPEN: let PermittedNumberOfCallsInHalfOpenState trial calls through and reject the
//     rest. Judge the trials the same way: at or above the threshold opens again, below closes.
//
// Each state starts with an empty window.
package circuitbreaker

import (
	"errors"
	"sync"
	"time"
)

type State string

const (
	Closed   State = "CLOSED"
	Open     State = "OPEN"
	HalfOpen State = "HALF_OPEN"
)

// ErrNotPermitted is returned without calling the function while the breaker rejects calls.
var ErrNotPermitted = errors.New("circuit breaker: call not permitted")

type Config struct {
	FailureRateThreshold                  float64 // percent
	SlidingWindowSize                     int
	MinimumNumberOfCalls                  int
	WaitDurationInOpenState               time.Duration
	PermittedNumberOfCallsInHalfOpenState int
}

type Breaker struct {
	mu         sync.Mutex
	cfg        Config
	now        func() time.Time
	state      State
	outcomes   []bool // oldest first, true = failure
	openedAt   time.Time
	trialsLeft int
}

// New returns a CLOSED breaker. Pass nil for now to use time.Now.
func New(cfg Config, now func() time.Time) *Breaker {
	if now == nil {
		now = time.Now
	}
	return &Breaker{cfg: cfg, now: now, state: Closed}
}

func (b *Breaker) State() State {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.state
}

// Do runs fn through the breaker and records its error as a failure.
func (b *Breaker) Do(fn func() error) error {
	if !b.tryAcquire() {
		return ErrNotPermitted
	}
	err := fn()
	b.record(err != nil)
	return err
}

func (b *Breaker) tryAcquire() bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.state == Open {
		if b.now().Sub(b.openedAt) < b.cfg.WaitDurationInOpenState {
			return false
		}
		b.transitionTo(HalfOpen)
	}
	if b.state == HalfOpen {
		if b.trialsLeft == 0 {
			return false
		}
		b.trialsLeft--
	}
	return true
}

func (b *Breaker) windowSize() int {
	if b.state == HalfOpen {
		return b.cfg.PermittedNumberOfCallsInHalfOpenState
	}
	return b.cfg.SlidingWindowSize
}

// failureRate returns the failure rate in percent, or -1 before enough calls.
func (b *Breaker) failureRate() float64 {
	needed := min(b.cfg.MinimumNumberOfCalls, b.windowSize())
	if len(b.outcomes) == 0 || len(b.outcomes) < needed {
		return -1
	}
	failures := 0
	for _, failed := range b.outcomes {
		if failed {
			failures++
		}
	}
	return float64(failures) / float64(len(b.outcomes)) * 100
}

func (b *Breaker) record(failed bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.state == Open {
		return
	}
	b.outcomes = append(b.outcomes, failed)
	if len(b.outcomes) > b.windowSize() {
		b.outcomes = b.outcomes[1:]
	}
	rate := b.failureRate()
	switch {
	case rate == -1:
	case rate >= b.cfg.FailureRateThreshold:
		b.transitionTo(Open)
	case b.state == HalfOpen:
		b.transitionTo(Closed)
	}
}

func (b *Breaker) transitionTo(state State) {
	b.state = state
	b.outcomes = nil
	switch state {
	case Open:
		b.openedAt = b.now()
	case HalfOpen:
		b.trialsLeft = b.cfg.PermittedNumberOfCallsInHalfOpenState
	}
}
