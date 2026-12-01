// Package bulkhead limits concurrent calls per dependency, like Resilience4j's semaphore
// Bulkhead: at most MaxConcurrentCalls calls run at once, and a call that finds the bulkhead
// full waits up to MaxWaitDuration for a slot before failing with ErrBulkheadFull.
// Give each dependency its own Bulkhead so a slow one fills only its own slots.
//
// The call still needs its own timeout (an http.Client timeout or a context deadline);
// otherwise a hung dependency keeps its slots forever.
package bulkhead

import (
	"context"
	"errors"
	"time"
)

// ErrBulkheadFull is returned when no slot frees up within MaxWaitDuration.
var ErrBulkheadFull = errors.New("bulkhead: full, call not permitted")

type Config struct {
	MaxConcurrentCalls int           // Resilience4j maxConcurrentCalls (default 25)
	MaxWaitDuration    time.Duration // Resilience4j maxWaitDuration (default 0: fail at once)
}

type Bulkhead struct {
	name    string
	slots   chan struct{}
	maxWait time.Duration
}

func New(name string, cfg Config) *Bulkhead {
	return &Bulkhead{name: name, slots: make(chan struct{}, cfg.MaxConcurrentCalls), maxWait: cfg.MaxWaitDuration}
}

// Available is the number of free slots (Resilience4j's availableConcurrentCalls).
func (b *Bulkhead) Available() int { return cap(b.slots) - len(b.slots) }

// Execute runs call in a slot. It fails with ErrBulkheadFull when no slot frees up within
// MaxWaitDuration, or with ctx.Err() when ctx ends first.
func (b *Bulkhead) Execute(ctx context.Context, call func(context.Context) error) error {
	if err := b.acquire(ctx); err != nil {
		return err
	}
	defer func() { <-b.slots }()
	return call(ctx)
}

func (b *Bulkhead) acquire(ctx context.Context) error {
	select {
	case b.slots <- struct{}{}:
		return nil
	default:
	}
	if b.maxWait <= 0 {
		return ErrBulkheadFull
	}
	timer := time.NewTimer(b.maxWait)
	defer timer.Stop()
	select {
	case b.slots <- struct{}{}:
		return nil
	case <-timer.C:
		return ErrBulkheadFull
	case <-ctx.Done():
		return ctx.Err()
	}
}
