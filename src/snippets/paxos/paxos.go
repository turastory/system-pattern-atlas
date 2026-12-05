// Package paxos is single-decree Paxos as Lamport's "Paxos Made Simple" describes it, extended
// to a log of instances the way its section 3 runs Multi-Paxos: an acceptor's promise covers every
// instance from a given one on, so a stable leader runs phase 1 once and then only phase 2.
//
// The acceptor keeps two things: the highest proposal number it promised and, per instance, the
// highest-numbered proposal it accepted. Messaging, retries and stable storage are left to the
// caller; Lamport requires the acceptor to record its response in stable storage before sending
// it.
package paxos

import (
	"errors"
	"fmt"
	"sync"
)

// Ballot is a proposal number. Proposers draw from disjoint sets (Round, Proposer), so two
// proposers never issue the same number.
type Ballot struct {
	Round    int `json:"round"`
	Proposer int `json:"proposer"`
}

// Less orders ballots by round, then by proposer id.
func (b Ballot) Less(o Ballot) bool {
	if b.Round != o.Round {
		return b.Round < o.Round
	}
	return b.Proposer < o.Proposer
}

func (b Ballot) String() string { return fmt.Sprintf("%d.%d", b.Round, b.Proposer) }

// Proposal is a numbered value an acceptor accepted.
type Proposal struct {
	Ballot Ballot `json:"ballot"`
	Value  string `json:"value"`
}

// Promise answers a prepare request: every proposal accepted in the instances it covers.
type Promise struct {
	OK       bool             `json:"ok"`
	Promised Ballot           `json:"promised"`
	Accepted map[int]Proposal `json:"accepted,omitempty"`
}

// Acceptor holds one acceptor's state. It is safe for concurrent use.
type Acceptor struct {
	mu       sync.Mutex
	Promised Ballot           `json:"promised"`
	Log      map[int]Proposal `json:"log"`
}

// Prepare is phase 1b. The acceptor promises n, for every instance from `from` on, only when n is
// greater than any number it already promised, and reports what it accepted in those instances.
func (a *Acceptor) Prepare(n Ballot, from int) Promise {
	a.mu.Lock()
	defer a.mu.Unlock()
	if !a.Promised.Less(n) {
		return Promise{OK: false, Promised: a.Promised}
	}
	a.Promised = n
	accepted := map[int]Proposal{}
	for instance, proposal := range a.Log {
		if instance >= from {
			accepted[instance] = proposal
		}
	}
	return Promise{OK: true, Promised: n, Accepted: accepted}
}

// Accept is phase 2b. The acceptor accepts unless it promised a number greater than n.
func (a *Acceptor) Accept(n Ballot, instance int, value string) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	if n.Less(a.Promised) {
		return false
	}
	a.Promised = n
	if a.Log == nil {
		a.Log = map[int]Proposal{}
	}
	a.Log[instance] = Proposal{Ballot: n, Value: value}
	return true
}

// ValueFor is the proposer's rule from phase 2a: among the promises, the value of the
// highest-numbered proposal accepted in `instance`, or `own` when none of them reported one.
// The second result says whether the proposer had to give up its own value.
func ValueFor(promises []Promise, instance int, own string) (string, bool) {
	var best *Proposal
	for _, promise := range promises {
		if p, ok := promise.Accepted[instance]; ok && (best == nil || best.Ballot.Less(p.Ballot)) {
			p := p
			best = &p
		}
	}
	if best == nil {
		return own, false
	}
	return best.Value, best.Value != own
}

// Transport sends one request to acceptor `to` and returns its answer; an error means no answer.
type Transport interface {
	Prepare(to int, n Ballot, from int) (Promise, error)
	Accept(to int, n Ballot, instance int, value string) (bool, error)
}

// ErrNoMajority means fewer than a majority of acceptors answered yes.
var ErrNoMajority = errors.New("paxos: no majority")

// Proposer runs both phases for one proposer id.
type Proposer struct {
	ID        int
	Acceptors int
	round     int
}

// Majority is the number of acceptors that must answer yes.
func (p *Proposer) Majority() int { return p.Acceptors/2 + 1 }

// NextBallot returns a ballot higher than any this proposer used and higher than `seen`.
func (p *Proposer) NextBallot(seen Ballot) Ballot {
	p.round = max(p.round, seen.Round) + 1
	return Ballot{Round: p.round, Proposer: p.ID}
}

// Prepare runs phase 1 for every instance from `from` on and returns the promises when a
// majority gave one. On refusal it returns the highest number an acceptor reported.
func (p *Proposer) Prepare(t Transport, n Ballot, from int) ([]Promise, Ballot, error) {
	var promises []Promise
	seen := n
	for to := range p.Acceptors {
		promise, err := t.Prepare(to, n, from)
		if err != nil {
			continue
		}
		if promise.OK {
			promises = append(promises, promise)
		} else if seen.Less(promise.Promised) {
			seen = promise.Promised
		}
	}
	if len(promises) < p.Majority() {
		return nil, seen, ErrNoMajority
	}
	return promises, seen, nil
}

// Accept runs phase 2 for one instance and reports whether a majority accepted.
func (p *Proposer) Accept(t Transport, n Ballot, instance int, value string) error {
	accepted := 0
	for to := range p.Acceptors {
		if ok, err := t.Accept(to, n, instance, value); err == nil && ok {
			accepted++
		}
	}
	if accepted < p.Majority() {
		return ErrNoMajority
	}
	return nil
}

// Propose chooses a value for one instance with both phases. The chosen value may be another
// proposer's, when a majority already reported one.
func (p *Proposer) Propose(t Transport, instance int, own string) (string, error) {
	n := p.NextBallot(Ballot{})
	promises, seen, err := p.Prepare(t, n, instance)
	if err != nil {
		p.NextBallot(seen)
		return "", err
	}
	value, _ := ValueFor(promises, instance, own)
	if err := p.Accept(t, n, instance, value); err != nil {
		return "", err
	}
	return value, nil
}
