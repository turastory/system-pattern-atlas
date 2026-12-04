// Package crdt has two state-based CRDTs: a grow-only counter and an observed-remove (add-wins)
// set. Merge is commutative, associative and idempotent, so replicas that received the same
// states in any order and any number of times hold the same value.
package crdt

import "sort"

// GCounter keeps one count per replica.
type GCounter map[string]int

// Increment adds n (n >= 0) to this replica's entry.
func (c GCounter) Increment(replica string, n int) {
	if n < 0 {
		panic("a GCounter only grows")
	}
	c[replica] += n
}

// Value is the sum of all entries.
func (c GCounter) Value() int {
	sum := 0
	for _, n := range c {
		sum += n
	}
	return sum
}

// Merge takes the larger count per replica from other.
func (c GCounter) Merge(other GCounter) {
	for replica, n := range other {
		if n > c[replica] {
			c[replica] = n
		}
	}
}

// ORSet gives each add a unique tag; a remove deletes the tags its replica has seen.
type ORSet struct {
	adds    map[string]string // tag -> element
	removed map[string]bool   // tags of removed adds (tombstones)
}

// NewORSet returns an empty set.
func NewORSet() *ORSet {
	return &ORSet{adds: map[string]string{}, removed: map[string]bool{}}
}

// Add adds element under a tag that no other add uses.
func (s *ORSet) Add(element, tag string) {
	s.adds[tag] = element
}

// Remove deletes the adds of element seen so far. An add this replica hasn't seen survives.
func (s *ORSet) Remove(element string) {
	for tag, e := range s.adds {
		if e == element {
			s.removed[tag] = true
		}
	}
}

// Elements lists the elements with at least one add that isn't removed, sorted.
func (s *ORSet) Elements() []string {
	seen := map[string]bool{}
	for tag, e := range s.adds {
		if !s.removed[tag] {
			seen[e] = true
		}
	}
	out := make([]string, 0, len(seen))
	for e := range seen {
		out = append(out, e)
	}
	sort.Strings(out)
	return out
}

// Tombstones is the number of removed tags the set still keeps.
func (s *ORSet) Tombstones() int {
	return len(s.removed)
}

// Merge takes the union of adds and of tombstones from other.
func (s *ORSet) Merge(other *ORSet) {
	for tag, e := range other.adds {
		s.adds[tag] = e
	}
	for tag := range other.removed {
		s.removed[tag] = true
	}
}

// Clone copies the set, as a replica would before sending its state.
func (s *ORSet) Clone() *ORSet {
	out := NewORSet()
	out.Merge(s)
	return out
}
