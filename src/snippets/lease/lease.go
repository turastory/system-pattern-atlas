// Package lease keeps a lease holder's own view of its lease, as the lease runs on this page
// use it:
//   - The server ends the lease TTL after it last received a renewal. The holder cannot see that
//     moment, so it counts from when it sent the renewal, which is no later than when the server
//     got it. Counting from when the reply arrived would add the reply's time in flight.
//   - It subtracts a margin for the server's clock running faster than its own, and stops acting
//     as the holder once that local deadline passes, even while renewals are still in flight.
//   - time.Now() carries a monotonic reading, and Sub/Before/After use it, so a wall-clock jump
//     does not move the deadline.
//   - It renews often enough that one late or lost renewal does not end the lease.
package lease

import (
	"errors"
	"sync"
	"time"
)

// Timing holds a lease's TTL, renewal interval and safety margin.
type Timing struct {
	TTL, RenewEvery, Margin time.Duration
}

// Check rejects a renewal interval that does not fit before the local deadline.
func (t Timing) Check() error {
	if t.RenewEvery <= 0 {
		return errors.New("RenewEvery must be > 0")
	}
	if t.Margin < 0 {
		return errors.New("Margin must be >= 0")
	}
	if t.RenewEvery >= t.TTL-t.Margin {
		return errors.New("RenewEvery must be shorter than TTL - Margin")
	}
	return nil
}

// ToleratedStall is the longest network stall the lease survives wherever it starts.
func (t Timing) ToleratedStall() time.Duration { return t.TTL - t.RenewEvery }

// Holder tracks the local deadline of one lease.
type Holder struct {
	mu       sync.Mutex
	timing   Timing
	lastSent time.Time
}

// NewHolder returns a holder with no successful renewal yet.
func NewHolder(timing Timing) (*Holder, error) {
	if err := timing.Check(); err != nil {
		return nil, err
	}
	return &Holder{timing: timing}, nil
}

// Renewed records a successful renewal (or the grant) sent at sentAt.
func (h *Holder) Renewed(sentAt time.Time) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if sentAt.After(h.lastSent) {
		h.lastSent = sentAt
	}
}

// ValidUntil is the local deadline.
func (h *Holder) ValidUntil() time.Time {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.lastSent.Add(h.timing.TTL - h.timing.Margin)
}

// Valid reports whether to keep acting as the holder; check it right before each guarded action.
func (h *Holder) Valid(now time.Time) bool {
	h.mu.Lock()
	renewed := !h.lastSent.IsZero()
	h.mu.Unlock()
	return renewed && now.Before(h.ValidUntil())
}
