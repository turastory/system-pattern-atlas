// Package flakytest holds the Go fixes from the flaky-test lab. A registry kept in a package
// variable made TestStartsEmpty depend on whether another test ran first, so it failed under
// -shuffle and on every repeat of -count; here each test builds its own Registry. The export
// test slept 50 ms for work that takes up to 52.5 ms; here it waits on the Finished channel.
package flakytest

import (
	"sync"
	"time"
)

// Registry holds coupon rates by code. Callers create their own with NewRegistry.
type Registry struct {
	mu      sync.Mutex
	coupons map[string]float64
}

func NewRegistry() *Registry { return &Registry{coupons: map[string]float64{}} }

func (r *Registry) Register(code string, rate float64) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.coupons[code] = rate
}

func (r *Registry) Count() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.coupons)
}

// Export runs work in the background and closes Finished when it is done.
type Export struct {
	Finished chan struct{}
	mu       sync.Mutex
	rows     int
}

// StartExport writes rows in the background after a delay. Tests pass 0; the wait is on
// Finished, never on a sleep.
func StartExport(rows int, delay time.Duration) *Export {
	e := &Export{Finished: make(chan struct{})}
	go func() {
		defer close(e.Finished)
		time.Sleep(delay)
		e.mu.Lock()
		e.rows = rows
		e.mu.Unlock()
	}()
	return e
}

func (e *Export) Rows() int {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.rows
}
