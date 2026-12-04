// Package vectorclock holds vector clocks (Mattern 1988, Fidge 1988) and a key's versions in
// the style of Dynamo (SOSP 2007): a write carries the clock its client read, versions that
// clock covers are replaced, and versions it does not cover stay as siblings for the client to
// merge. Same rules as vectorClock.ts in this folder, without clock truncation.
//
// https://vs.inf.ethz.ch/publ/papers/VirtTimeGlobStates.pdf
// https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf
package vectorclock

import "slices"

// Clock holds one counter per node; a missing node counts as 0.
type Clock map[string]int

// Order is how one clock relates to another.
type Order int

const (
	Equal Order = iota
	Before
	After
	Concurrent
)

// Compare reports how a relates to b, entry by entry.
func Compare(a, b Clock) Order {
	less, greater := false, false
	for node := range Merge(a, b) {
		switch {
		case a[node] < b[node]:
			less = true
		case a[node] > b[node]:
			greater = true
		}
	}
	switch {
	case less && greater:
		return Concurrent
	case less:
		return Before
	case greater:
		return After
	}
	return Equal
}

// Merge returns the entrywise maximum.
func Merge(clocks ...Clock) Clock {
	merged := Clock{}
	for _, clock := range clocks {
		for node, counter := range clock {
			merged[node] = max(merged[node], counter)
		}
	}
	return merged
}

// Increment returns clock with node's entry one higher.
func Increment(clock Clock, node string) Clock {
	next := Merge(clock)
	next[node]++
	return next
}

// Version is one value of the key with its clock.
type Version struct {
	Value string
	Clock Clock
}

// Store keeps every version of one key that no other version descends from.
type Store struct {
	versions []Version
}

// Read returns the sibling values and their merged clock, the context for the next write.
func (s *Store) Read() ([]string, Clock) {
	values := make([]string, 0, len(s.versions))
	clocks := make([]Clock, 0, len(s.versions))
	for _, v := range s.versions {
		values = append(values, v.Value)
		clocks = append(clocks, v.Clock)
	}
	return values, Merge(clocks...)
}

// Write stores value written through node by a client that read context.
func (s *Store) Write(value string, context Clock, node string) Version {
	v := Version{Value: value, Clock: Increment(context, node)}
	s.Receive(v)
	return v
}

// Receive adds a version from a write or another replica.
func (s *Store) Receive(v Version) {
	covered := func(o Order) bool { return o == Before || o == Equal }
	for _, kept := range s.versions {
		if covered(Compare(v.Clock, kept.Clock)) {
			return
		}
	}
	s.versions = slices.DeleteFunc(s.versions, func(kept Version) bool {
		return covered(Compare(kept.Clock, v.Clock))
	})
	s.versions = append(s.versions, v)
}
