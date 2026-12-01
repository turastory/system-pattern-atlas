// Package jitter picks the wait before a retry with exponential backoff and jitter, the same as
// jitter.ts. The cap of retry n (n = 1 for the first retry) is
// min(MaxWait, Wait * Multiplier^(n-1)).
//   - None: wait exactly the cap. Clients that failed together retry together.
//   - Full: random(0, cap). The AWS SDKs' standard mode and Envoy work this way.
//   - Equal: cap/2 + random(0, cap/2).
//   - Decorrelated: min(MaxWait, random(Wait, previous*3)), starting from previous = Wait.
//   - Randomized: Resilience4j's randomized exponential wait. It spreads the uncapped wait by
//     +-Factor and caps afterwards, so far enough along every client waits exactly MaxWait.
package jitter

import (
	"context"
	"math"
	"math/rand/v2"
	"time"
)

type Kind int

const (
	None Kind = iota
	Full
	Equal
	Decorrelated
	Randomized
)

type Policy struct {
	Wait       time.Duration // Resilience4j waitDuration
	Multiplier float64       // exponentialBackoffMultiplier; Decorrelated uses 3
	MaxWait    time.Duration // exponentialMaxWaitDuration
	Factor     float64       // randomizedWaitFactor, used by Randomized only
}

func uncapped(n int, p Policy) float64 {
	return float64(p.Wait) * math.Pow(p.Multiplier, float64(n-1))
}

// Cap returns the wait before retry n without jitter.
func Cap(n int, p Policy) time.Duration {
	return time.Duration(min(uncapped(n, p), float64(p.MaxWait)))
}

// Backoff picks the waits for the retries of one call. It is not safe for concurrent use;
// make one per call.
type Backoff struct {
	Kind     Kind
	Policy   Policy
	Random   func() float64 // returns a value in [0, 1); nil means rand.Float64
	retries  int
	previous float64
}

// Next returns the wait before the next retry.
func (b *Backoff) Next() time.Duration {
	random := b.Random
	if random == nil {
		random = rand.Float64
	}
	p := b.Policy
	b.retries++
	capped := float64(Cap(b.retries, p))
	switch b.Kind {
	case Full:
		return time.Duration(random() * capped)
	case Equal:
		return time.Duration(capped/2 + random()*capped/2)
	case Decorrelated:
		if b.previous == 0 {
			b.previous = float64(p.Wait)
		}
		low, high := float64(p.Wait), b.previous*3
		b.previous = min(float64(p.MaxWait), low+random()*(high-low))
		return time.Duration(b.previous)
	case Randomized:
		grown := uncapped(b.retries, p)
		delta := grown * p.Factor
		spread := max(float64(time.Millisecond), grown-delta+random()*2*delta)
		return time.Duration(min(spread, float64(p.MaxWait)))
	default:
		return time.Duration(capped)
	}
}

// Do runs call until it succeeds, returns an error retryable rejects, uses up maxAttempts (the
// first attempt included), or ctx ends. It waits b.Next() before each retry.
func Do(ctx context.Context, b *Backoff, maxAttempts int, retryable func(error) bool, call func(context.Context) error) error {
	for attempt := 1; ; attempt++ {
		err := call(ctx)
		if err == nil || !retryable(err) || attempt >= maxAttempts {
			return err
		}
		timer := time.NewTimer(b.Next())
		select {
		case <-timer.C:
		case <-ctx.Done():
			timer.Stop()
			return err
		}
	}
}
