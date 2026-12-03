// Package tokenbucket is a token bucket that can either reject a request at once or make it wait.
//
// The bucket holds at most Burst tokens and starts full; tokens come back at Rate per second,
// computed from the elapsed time whenever the bucket is read. Allow takes a token or refuses
// (answer 429). Wait takes the token now and sleeps until the bucket has paid it back, and gives
// up without taking anything when that would outlast the context's deadline.
// golang.org/x/time/rate.Limiter is the same algorithm (Allow, Reserve, Wait) if you can take the
// dependency.
package tokenbucket

import (
	"context"
	"errors"
	"math"
	"sync"
	"time"
)

// ErrWouldExceedDeadline is returned by Wait when the token would come back after the deadline.
var ErrWouldExceedDeadline = errors.New("tokenbucket: wait would exceed context deadline")

type Bucket struct {
	Rate  float64 // tokens per second (API Gateway rateLimit)
	Burst float64 // capacity and initial tokens (API Gateway burstLimit)

	mu      sync.Mutex
	tokens  float64
	updated time.Time
	started bool
}

// advance refills the bucket up to now. Callers hold mu.
func (b *Bucket) advance(now time.Time) {
	if !b.started {
		b.tokens, b.updated, b.started = b.Burst, now, true
		return
	}
	b.tokens = math.Min(b.Burst, b.tokens+now.Sub(b.updated).Seconds()*b.Rate)
	b.updated = now
}

func (b *Bucket) until(missing float64) time.Duration {
	return time.Duration(math.Ceil(missing / b.Rate * float64(time.Second)))
}

// Allow takes a token at now, or says how long until one is back.
func (b *Bucket) Allow(now time.Time) (ok bool, retryAfter time.Duration) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.advance(now)
	if b.tokens >= 1 {
		b.tokens--
		return true, 0
	}
	return false, b.until(1 - b.tokens)
}

// Reserve takes a token at now even when none is left and returns how long the caller must wait.
// When the wait would be longer than maxWait it takes nothing and returns ok == false.
func (b *Bucket) Reserve(now time.Time, maxWait time.Duration) (ok bool, wait time.Duration) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.advance(now)
	if b.tokens < 1 {
		wait = b.until(1 - b.tokens)
	}
	if wait > maxWait {
		return false, wait
	}
	b.tokens--
	return true, wait
}

// Wait blocks until the caller may go ahead.
func (b *Bucket) Wait(ctx context.Context) error {
	maxWait := time.Duration(math.MaxInt64)
	if deadline, ok := ctx.Deadline(); ok {
		maxWait = time.Until(deadline)
	}
	ok, wait := b.Reserve(time.Now(), maxWait)
	if !ok {
		return ErrWouldExceedDeadline
	}
	if wait == 0 {
		return nil
	}
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-timer.C:
		return nil
	case <-ctx.Done():
		// The token stays taken; x/time/rate gives it back with Reservation.Cancel.
		return ctx.Err()
	}
}
