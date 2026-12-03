// Package leakybucket has both leaky buckets: GCRA, the meter, which decides at once whether a
// request conforms, and Pacer, the queue, which makes accepted requests wait so they go out
// evenly spaced.
//
// Both take Rate (requests per second) and Burst (how many may be ahead of that rate) and accept
// the same requests. GCRA keeps one time per key, the theoretical arrival time (ATM Forum TM 4.0
// virtual scheduling with I = 1/Rate and L = Burst x I), so it fits a single atomic update in a
// shared store. A token bucket of Burst+1 tokens refilled at Rate decides the same way.
package leakybucket

import (
	"context"
	"errors"
	"sync"
	"time"
)

type GCRA struct {
	Rate  float64 // requests per second
	Burst int     // requests allowed ahead of the rate

	mu  sync.Mutex
	tat time.Time // theoretical arrival time; zero before the first request
}

func (g *GCRA) increment() time.Duration { return time.Duration(float64(time.Second) / g.Rate) }

// Allow says whether a request at now conforms; if not, how long until one would.
func (g *GCRA) Allow(now time.Time) (ok bool, retryAfter time.Duration) {
	g.mu.Lock()
	defer g.mu.Unlock()
	inc := g.increment()
	limit := time.Duration(g.Burst) * inc
	tat := g.tat
	if tat.IsZero() || tat.Before(now) {
		tat = now
	}
	if tat.After(now.Add(limit)) {
		return false, tat.Sub(now.Add(limit))
	}
	g.tat = tat.Add(inc)
	return true, 0
}

// ErrFull is returned by Pacer.Take when Burst requests are already waiting.
var ErrFull = errors.New("leakybucket: queue full")

// Pacer lets one request go every 1/Rate; up to Burst more wait their turn.
type Pacer struct {
	Rate  float64
	Burst int

	mu   sync.Mutex
	next time.Time // when the next accepted request may go
}

// reserve returns when a request at now may go, or ok == false when the queue is full.
func (p *Pacer) reserve(now time.Time) (at time.Time, ok bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	inc := time.Duration(float64(time.Second) / p.Rate)
	at = p.next
	if at.Before(now) {
		at = now
	}
	// Each request scheduled after now is one waiting; at most Burst may wait.
	if at.Sub(now) > time.Duration(p.Burst)*inc {
		return time.Time{}, false
	}
	p.next = at.Add(inc)
	return at, true
}

// Take blocks until the caller's turn, like uber-go/ratelimit's Take, and returns ErrFull at once
// when the queue is full. A canceled context gives up the wait but not the slot.
func (p *Pacer) Take(ctx context.Context) error {
	at, ok := p.reserve(time.Now())
	if !ok {
		return ErrFull
	}
	wait := time.Until(at)
	if wait <= 0 {
		return nil
	}
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-timer.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
