// Package gossip holds the membership rules of SWIM (Das, Gupta and Motivala, DSN 2002) as
// HashiCorp memberlist runs them, and memberlist's formulas for the suspicion timeout and the
// number of gossip retransmits.
//
// Merging an update, as memberlist's aliveNode, suspectNode and deadNode do:
//   - alive needs a higher incarnation than the entry has (this also brings a dead member back);
//   - suspect applies to an alive entry at the same or a higher incarnation;
//   - dead applies to any entry that is not dead yet, at the same or a higher incarnation;
//   - only the member itself raises its incarnation: when it hears it is suspected or dead, it
//     answers with alive at a higher incarnation (a refutation).
//
// https://www.cs.cornell.edu/projects/Quicksilver/public_pdfs/SWIM.pdf
// https://github.com/hashicorp/memberlist/blob/v0.5.4/state.go
package gossip

import (
	"math"
	"sync"
	"time"
)

// State of a member as one peer sees it.
type State int

const (
	Alive State = iota
	Suspect
	Dead
)

// Update is one membership message, piggybacked on a ping or ack or gossiped.
type Update struct {
	Member      string
	State       State
	Incarnation uint64
}

type entry struct {
	state       State
	incarnation uint64
}

// Membership is one member's view of the group.
type Membership struct {
	Self        string
	mu          sync.Mutex
	incarnation uint64
	entries     map[string]entry
}

// NewMembership starts an empty view for self.
func NewMembership(self string) *Membership {
	return &Membership{Self: self, entries: map[string]entry{}}
}

// Apply merges u. It returns the update to gossip on and true when the view changed or self
// refutes, and false when u was old news.
func (m *Membership) Apply(u Update) (Update, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if u.Member == m.Self {
		if u.State == Alive || u.Incarnation < m.incarnation {
			return Update{}, false
		}
		m.incarnation = u.Incarnation + 1
		return Update{Member: m.Self, State: Alive, Incarnation: m.incarnation}, true
	}
	cur, known := m.entries[u.Member]
	accepted := !known
	if known {
		switch u.State {
		case Alive:
			accepted = u.Incarnation > cur.incarnation
		case Suspect:
			accepted = u.Incarnation >= cur.incarnation && cur.state == Alive
		case Dead:
			accepted = u.Incarnation >= cur.incarnation && cur.state != Dead
		}
	}
	if !accepted {
		return Update{}, false
	}
	m.entries[u.Member] = entry{state: u.State, incarnation: u.Incarnation}
	return u, true
}

// StateOf returns what this view says about member, and false if it does not know it.
func (m *Membership) StateOf(member string) (State, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if member == m.Self {
		return Alive, true
	}
	e, ok := m.entries[member]
	return e.state, ok
}

// SuspicionTimeout is suspicionMult * max(1, log10(n)) * probeInterval (memberlist util.go):
// how long a confirmed suspect stays suspect before it is declared dead.
func SuspicionTimeout(suspicionMult, n int, probeInterval time.Duration) time.Duration {
	scale := math.Max(1, math.Log10(math.Max(1, float64(n))))
	return time.Duration(float64(suspicionMult) * scale * float64(probeInterval))
}

// RetransmitLimit is retransmitMult * ceil(log10(n+1)): how many times each member retransmits
// one gossip message.
func RetransmitLimit(retransmitMult, n int) int {
	return retransmitMult * int(math.Ceil(math.Log10(float64(n+1))))
}
