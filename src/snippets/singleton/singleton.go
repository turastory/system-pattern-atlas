// Package singleton shows a lazily built process-wide instance with sync.OnceValue, and the
// injected alternative. OnceValue runs the constructor once even when many goroutines ask at the
// same moment; the others wait for it to return. Code that receives the instance as a parameter
// shows the dependency in its signature, and a test passes its own.
package singleton

import (
	"sync"
	"sync/atomic"
)

// Store is a small feature-flag store, safe for concurrent use.
type Store struct {
	mu sync.Mutex
	on map[string]bool
}

// NewStore returns a store with every flag off.
func NewStore() *Store { return &Store{on: map[string]bool{}} }

// Enable turns a flag on.
func (s *Store) Enable(name string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.on[name] = true
}

// Enabled reports whether a flag is on.
func (s *Store) Enabled(name string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.on[name]
}

// built counts constructor calls so the test can check there was one.
var built atomic.Int32

// Default is the process-wide store, built on first use.
var Default = sync.OnceValue(func() *Store {
	built.Add(1)
	return NewStore()
})

// Checkout reads the flags it is given; main passes Default(), a test passes NewStore().
type Checkout struct{ Flags *Store }

// Flow names the checkout flow to render.
func (c Checkout) Flow() string {
	if c.Flags.Enabled("new-checkout") {
		return "new"
	}
	return "classic"
}
