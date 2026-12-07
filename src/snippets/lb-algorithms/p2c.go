// Package lbalgorithms picks a backend per request with round robin or with the power of two
// random choices over requests in flight, the default of Envoy's LEAST_REQUEST
// (choice_count 2) and of nginx's "random two least_conn".
//
// Two random choices need no scan over all backends and no shared view: each balancer counts
// only its own requests in flight. Mitzenmacher showed that two choices instead of one give an
// exponential improvement in the expected time in the system, while a third choice helps only
// by a constant factor. https://www.eecs.harvard.edu/~michaelm/postscripts/tpds2001.pdf
package lbalgorithms

import (
	"math/rand/v2"
	"sync/atomic"
)

// Backend is one upstream with the number of this balancer's requests in flight on it.
type Backend struct {
	Name     string
	inFlight atomic.Int64
}

// InFlight is the number of requests this balancer has sent to b and not yet seen finish.
func (b *Backend) InFlight() int64 { return b.inFlight.Load() }

// RoundRobin hands out the backends in turn. Safe for concurrent use.
type RoundRobin struct {
	backends []*Backend
	next     atomic.Uint64
}

func NewRoundRobin(backends []*Backend) *RoundRobin { return &RoundRobin{backends: backends} }

// Acquire returns the next backend and a release func to call when its request finishes.
func (r *RoundRobin) Acquire() (*Backend, func()) {
	b := r.backends[(r.next.Add(1)-1)%uint64(len(r.backends))]
	b.inFlight.Add(1)
	return b, func() { b.inFlight.Add(-1) }
}

// P2C draws two different backends at random and keeps the one with fewer requests in flight.
type P2C struct {
	backends []*Backend
	// IntN returns a random int in [0, n); rand.IntN when nil. Tests pass a seeded source.
	IntN func(n int) int
}

func NewP2C(backends []*Backend) *P2C { return &P2C{backends: backends} }

// Acquire picks a backend and counts the request in flight until release is called.
func (p *P2C) Acquire() (*Backend, func()) {
	intN := p.IntN
	if intN == nil {
		intN = rand.IntN
	}
	b := p.backends[0]
	if n := len(p.backends); n > 1 {
		first := intN(n)
		second := (first + 1 + intN(n-1)) % n
		b = p.backends[first]
		if other := p.backends[second]; other.InFlight() < b.InFlight() {
			b = other
		}
	}
	b.inFlight.Add(1)
	return b, func() { b.inFlight.Add(-1) }
}
