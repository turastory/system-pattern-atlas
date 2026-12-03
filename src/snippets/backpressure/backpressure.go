// Package backpressure shows two ways a consumer limits a faster producer:
//
//   - A bounded channel. A send succeeds without blocking only while the buffer is not full, so
//     a producer goroutine waits once the consumer falls HighWaterMark items behind
//     (Pipe), or drops the item when it must not wait (TryOffer).
//   - Demand, the producer side of Reactive Streams request(n): requests add up, n <= 0 is an
//     error, and the producer sends only while demand is left. Across a network that allows at
//     most `window` items per round trip (MaxThroughput).
package backpressure

import (
	"context"
	"errors"
	"math"
	"sync"
)

// Pipe copies items from src to a channel with room for highWaterMark items and returns it.
// When the consumer is slower, the send blocks and the copy loop stops reading src.
func Pipe[T any](ctx context.Context, src <-chan T, highWaterMark int) <-chan T {
	out := make(chan T, highWaterMark)
	go func() {
		defer close(out)
		for item := range src {
			select {
			case out <- item: // waits while out is full
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}

// TryOffer sends item if ch has room and reports false (the item is dropped) if it is full.
// Use it where the producer must not wait, such as a source that can't slow down.
func TryOffer[T any](ch chan<- T, item T) bool {
	select {
	case ch <- item:
		return true
	default:
		return false
	}
}

// ErrNonPositiveRequest is returned by Request for n <= 0 (Reactive Streams rule 3.9).
var ErrNonPositiveRequest = errors.New("backpressure: request(n) needs n > 0")

// Demand counts items the consumer has requested and the producer hasn't sent yet.
type Demand struct {
	mu          sync.Mutex
	cond        *sync.Cond
	outstanding int64
	cancelled   bool
}

func NewDemand() *Demand {
	d := &Demand{}
	d.cond = sync.NewCond(&d.mu)
	return d
}

// Request adds n to the demand. A demand of math.MaxInt64 means unbounded (rule 3.17).
func (d *Demand) Request(n int64) error {
	if n <= 0 {
		return ErrNonPositiveRequest
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.outstanding > math.MaxInt64-n {
		d.outstanding = math.MaxInt64
	} else {
		d.outstanding += n
	}
	d.cond.Broadcast()
	return nil
}

// TryTake uses one unit of demand and reports false when none is left.
func (d *Demand) TryTake() bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.takeLocked()
}

// Take waits for demand and uses one unit; false once Cancel was called.
func (d *Demand) Take() bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	for d.outstanding == 0 && !d.cancelled {
		d.cond.Wait()
	}
	return d.takeLocked()
}

// Cancel wakes a waiting Take and makes every later Take return false.
func (d *Demand) Cancel() {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.cancelled = true
	d.cond.Broadcast()
}

func (d *Demand) takeLocked() bool {
	if d.cancelled || d.outstanding == 0 {
		return false
	}
	if d.outstanding != math.MaxInt64 {
		d.outstanding--
	}
	return true
}

// Pending reports the demand left.
func (d *Demand) Pending() int64 {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.outstanding
}

// MaxThroughput is the most items per second when window items may be unanswered per round trip.
func MaxThroughput(window int, rttMillis float64) float64 {
	return float64(window) * 1000 / rttMillis
}
