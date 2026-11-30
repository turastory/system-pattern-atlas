// Package backoff computes capped exponential backoff with gRPC's retryPolicy rules
// (gRFC A6, grpc-go stream.go), the same as backoff.ts:
//   - The n-th retry (n = 1 for the first) waits min(InitialBackoff * BackoffMultiplier^(n-1),
//     MaxBackoff), multiplied by gRPC's random factor in [0.8, 1.2).
//   - MaxAttempts counts the first attempt.
//   - Without MaxBackoff the waits grow without bound, so always set one.
//
// A grpc-go client gets this from its service config and needs no code; Do is for calls
// that don't go through gRPC.
package backoff

import (
	"context"
	"math"
	"math/rand/v2"
	"time"
)

type Policy struct {
	MaxAttempts       int           // retryPolicy maxAttempts, the first attempt included
	InitialBackoff    time.Duration // retryPolicy initialBackoff
	MaxBackoff        time.Duration // retryPolicy maxBackoff
	BackoffMultiplier float64       // retryPolicy backoffMultiplier; 1 is a fixed wait
}

// Cap returns the wait before retry n (1 = first retry) before jitter.
func Cap(n int, p Policy) time.Duration {
	grown := float64(p.InitialBackoff) * math.Pow(p.BackoffMultiplier, float64(n-1))
	return time.Duration(min(grown, float64(p.MaxBackoff)))
}

// Delay returns the wait before retry n with gRPC's jitter. random returns a value in [0, 1).
func Delay(n int, p Policy, random func() float64) time.Duration {
	return time.Duration(float64(Cap(n, p)) * (0.8 + 0.4*random()))
}

// Curve returns the cap of every retry the policy allows (MaxAttempts-1 values).
func Curve(p Policy) []time.Duration {
	curve := make([]time.Duration, 0, max(0, p.MaxAttempts-1))
	for n := 1; n < p.MaxAttempts; n++ {
		curve = append(curve, Cap(n, p))
	}
	return curve
}

// Do runs call until it succeeds, returns an error retryable rejects, uses up MaxAttempts,
// or ctx ends. It waits Delay before each retry.
func Do(ctx context.Context, p Policy, retryable func(error) bool, call func(ctx context.Context) error) error {
	for attempt := 1; ; attempt++ {
		err := call(ctx)
		if err == nil || !retryable(err) || attempt >= p.MaxAttempts {
			return err
		}
		timer := time.NewTimer(Delay(attempt, p, rand.Float64))
		select {
		case <-timer.C:
		case <-ctx.Done():
			timer.Stop()
			return err
		}
	}
}
