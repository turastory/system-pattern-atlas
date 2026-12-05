// Package configpush guards against a bad configuration push:
//   - Holder (on each server) validates a new config before applying it. On failure it keeps
//     the last known good config and returns the error, so the pusher sees the rejection.
//   - Rollout (in the pusher) sends a config wave by wave, polls the health of every server it
//     has reached during each bake time, and on the first unhealthy server stops and pushes
//     the previous config back to the servers it reached.
package configpush

import (
	"context"
	"fmt"
	"sync"
	"time"
)

// Holder keeps the config a server runs and its version.
type Holder[T any] struct {
	mu       sync.RWMutex
	current  T
	version  int
	validate func(T) error
}

// NewHolder starts at version 1 with a config the caller already trusts.
func NewHolder[T any](initial T, validate func(T) error) *Holder[T] {
	return &Holder[T]{current: initial, version: 1, validate: validate}
}

// Current returns the config in use and its version.
func (h *Holder[T]) Current() (T, int) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.current, h.version
}

// Apply switches to next if it validates. Otherwise it keeps the last known good config.
func (h *Holder[T]) Apply(next T) (int, error) {
	if err := h.validate(next); err != nil {
		return 0, fmt.Errorf("config rejected, keeping the last known good one: %w", err)
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	h.current = next
	h.version++
	return h.version, nil
}

// Fleet is what Rollout needs from the servers.
type Fleet[Target any] interface {
	// Push sends the new config; an error means the server rejected it.
	Push(ctx context.Context, target Target) error
	Healthy(ctx context.Context, target Target) bool
	// Rollback sends the previous config back.
	Rollback(ctx context.Context, target Target) error
}

// Halt says why a rollout stopped.
type Halt[Target any] struct {
	Target Target
	Reason string // "rejected" or "unhealthy"
}

// Rollout pushes wave by wave and watches each wave for bake. It returns the servers it
// reached and, if it stopped early, why.
func Rollout[Target any](
	ctx context.Context, fleet Fleet[Target], waves [][]Target, bake, poll time.Duration,
) ([]Target, *Halt[Target], error) {
	var reached []Target
	stop := func(target Target, reason string) ([]Target, *Halt[Target], error) {
		for _, done := range reached {
			if err := fleet.Rollback(ctx, done); err != nil {
				return reached, &Halt[Target]{target, reason}, err
			}
		}
		return reached, &Halt[Target]{target, reason}, nil
	}
	for _, wave := range waves {
		for _, target := range wave {
			reached = append(reached, target)
			if err := fleet.Push(ctx, target); err != nil {
				return stop(target, "rejected")
			}
		}
		until := time.Now().Add(bake)
		for {
			for _, target := range reached {
				if !fleet.Healthy(ctx, target) {
					return stop(target, "unhealthy")
				}
			}
			if !time.Now().Before(until) {
				break
			}
			select {
			case <-ctx.Done():
				return reached, nil, ctx.Err()
			case <-time.After(poll):
			}
		}
	}
	return reached, nil, nil
}
