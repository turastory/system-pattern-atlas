// Package quorum sends one write to N replicas in parallel and reports success as soon as W
// of them acknowledge, or failure as soon as W can no longer be reached. The slow replicas
// still receive the write; the caller just stops waiting for them.
package quorum

import (
	"context"
	"errors"
	"fmt"
)

// Replica is one copy of the data, e.g. a client for one node.
type Replica interface {
	Write(ctx context.Context, key, value string) error
}

// ErrQuorum is returned when too many replicas failed for W acknowledgements.
var ErrQuorum = errors.New("quorum not reached")

// Majority is the smallest majority of n: n/2 + 1.
func Majority(n int) int { return n/2 + 1 }

// Write sends key=value to every replica and returns once w have acknowledged. It returns
// ErrQuorum (wrapping the replica errors) once len(replicas)-w+1 have failed.
func Write(ctx context.Context, replicas []Replica, w int, key, value string) error {
	n := len(replicas)
	if w < 1 || w > n {
		return fmt.Errorf("w = %d with %d replicas", w, n)
	}
	results := make(chan error, n)
	for _, r := range replicas {
		go func(r Replica) { results <- r.Write(ctx, key, value) }(r)
	}
	acks, failures := 0, []error{}
	for range n {
		select {
		case err := <-results:
			if err == nil {
				acks++
				if acks == w {
					return nil
				}
				continue
			}
			failures = append(failures, err)
			if len(failures) > n-w {
				return fmt.Errorf("%w: %d of %d failed: %w", ErrQuorum, len(failures), n, errors.Join(failures...))
			}
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	return ErrQuorum
}
