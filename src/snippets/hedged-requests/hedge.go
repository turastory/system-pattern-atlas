// Package hedge sends hedged requests with the rules of gRPC's hedgingPolicy (gRFC A6), the
// same as hedge.ts:
//   - the first attempt goes out at once; while no attempt has succeeded, another copy goes out
//     every HedgingDelay, up to MaxAttempts copies in all (0 sends them all at once);
//   - the first success wins and the context of every other copy is cancelled;
//   - a non-fatal error sends the next copy at once; any other error cancels the rest and is
//     returned;
//   - when every copy has failed, the last error is returned.
//
// Budget caps the extra copies at a share of requests, the way Finagle's BackupRequestFilter
// caps backups with maxExtraLoad. Only hedge calls that are safe to run more than once.
package hedge

import (
	"context"
	"math"
	"sync"
	"time"
)

// Policy mirrors hedgingPolicy in a gRPC service config.
type Policy struct {
	MaxAttempts  int           // copies sent at most, the first included (gRPC default cap: 5)
	HedgingDelay time.Duration // wait before each further copy
	IsNonFatal   func(error) bool
}

// Budget allows MaxExtraLoad extra copies per request, keeping at most MaxBalance unused.
type Budget struct {
	MaxExtraLoad float64
	MaxBalance   float64

	mu     sync.Mutex
	credit float64
}

// OnRequest adds MaxExtraLoad worth of allowance for a new request.
func (b *Budget) OnRequest() {
	b.mu.Lock()
	defer b.mu.Unlock()
	credit := math.Round((b.credit+b.MaxExtraLoad)*1e9) / 1e9
	b.credit = math.Min(b.MaxBalance, credit)
}

// TryHedge takes one extra copy's worth if there is one.
func (b *Budget) TryHedge() bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.credit < 1 {
		return false
	}
	b.credit--
	return true
}

type result[T any] struct {
	value T
	err   error
}

// Do sends send as hedged copies under p and returns the first success. budget may be nil.
func Do[T any](
	ctx context.Context,
	p Policy,
	budget *Budget,
	send func(ctx context.Context, attempt int) (T, error),
) (T, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel() // cancels the copies still running once one has won

	if budget != nil {
		budget.OnRequest()
	}
	results := make(chan result[T], p.MaxAttempts)
	sent, inFlight, stopped := 0, 0, false
	launch := func() bool {
		if stopped || sent >= p.MaxAttempts {
			return false
		}
		if sent > 0 && budget != nil && !budget.TryHedge() {
			stopped = true
			return false
		}
		sent++
		inFlight++
		go func(attempt int) {
			value, err := send(ctx, attempt)
			results <- result[T]{value, err}
		}(sent)
		return true
	}

	launch()
	if p.HedgingDelay <= 0 {
		for launch() {
		}
	}
	timer := time.NewTimer(p.HedgingDelay)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			var zero T
			return zero, ctx.Err()
		case <-timer.C:
			if launch() {
				timer.Reset(p.HedgingDelay)
			}
		case r := <-results:
			inFlight--
			if r.err == nil {
				return r.value, nil
			}
			if p.IsNonFatal == nil || !p.IsNonFatal(r.err) {
				return r.value, r.err
			}
			if launch() {
				if !timer.Stop() {
					select {
					case <-timer.C:
					default:
					}
				}
				timer.Reset(p.HedgingDelay)
			} else if inFlight == 0 {
				return r.value, r.err
			}
		}
	}
}
