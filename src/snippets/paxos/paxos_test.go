package paxos

import (
	"errors"
	"testing"
)

// memory delivers requests to in-process acceptors; a down acceptor never answers.
type memory struct {
	acceptors []*Acceptor
	down      map[int]bool
	trips     int
}

func newMemory(n int) *memory {
	m := &memory{down: map[int]bool{}}
	for range n {
		m.acceptors = append(m.acceptors, &Acceptor{})
	}
	return m
}

var errDown = errors.New("down")

func (m *memory) Prepare(to int, n Ballot, from int) (Promise, error) {
	m.trips++
	if m.down[to] {
		return Promise{}, errDown
	}
	return m.acceptors[to].Prepare(n, from), nil
}

func (m *memory) Accept(to int, n Ballot, instance int, value string) (bool, error) {
	m.trips++
	if m.down[to] {
		return false, errDown
	}
	return m.acceptors[to].Accept(n, instance, value), nil
}

func TestChoosesWithOneAcceptorDownButNotTwo(t *testing.T) {
	m := newMemory(3)
	p := &Proposer{ID: 1, Acceptors: 3}
	m.down[2] = true
	if got, err := p.Propose(m, 1, "A"); err != nil || got != "A" {
		t.Fatalf("one down: got %q, %v", got, err)
	}
	m.down[1] = true
	if _, err := p.Propose(m, 2, "A"); !errors.Is(err, ErrNoMajority) {
		t.Fatalf("two down: want ErrNoMajority, got %v", err)
	}
}

func TestLaterProposerReproposesTheAcceptedValue(t *testing.T) {
	m := newMemory(3)
	p1 := &Proposer{ID: 1, Acceptors: 3}
	n1 := p1.NextBallot(Ballot{})
	if _, _, err := p1.Prepare(m, n1, 1); err != nil {
		t.Fatal(err)
	}
	// p1 reaches only acceptors 0 and 1 with its accept request: A is chosen.
	m.acceptors[0].Accept(n1, 1, "A")
	m.acceptors[1].Accept(n1, 1, "A")

	// p2 hears from acceptors 1 and 2 only; acceptor 1 reports A.
	m.down[0] = true
	p2 := &Proposer{ID: 2, Acceptors: 3}
	got, err := p2.Propose(m, 1, "B")
	if err != nil || got != "A" {
		t.Fatalf("got %q, %v; want A", got, err)
	}
}

func TestValueForPicksTheHighestNumberedProposal(t *testing.T) {
	promises := []Promise{
		{OK: true, Accepted: map[int]Proposal{1: {Ballot{1, 1}, "A"}}},
		{OK: true, Accepted: map[int]Proposal{1: {Ballot{2, 2}, "B"}}},
		{OK: true},
	}
	if v, gaveUp := ValueFor(promises, 1, "C"); v != "B" || !gaveUp {
		t.Fatalf("got %q %v", v, gaveUp)
	}
	if v, gaveUp := ValueFor([]Promise{{OK: true}}, 1, "C"); v != "C" || gaveUp {
		t.Fatalf("got %q %v", v, gaveUp)
	}
}

func TestDuellingProposersChooseNothing(t *testing.T) {
	m := newMemory(3)
	p1 := &Proposer{ID: 1, Acceptors: 3}
	p2 := &Proposer{ID: 2, Acceptors: 3}
	n1 := p1.NextBallot(Ballot{})
	if _, _, err := p1.Prepare(m, n1, 1); err != nil {
		t.Fatal(err)
	}
	for range 4 {
		n2 := p2.NextBallot(n1)
		if _, _, err := p2.Prepare(m, n2, 1); err != nil {
			t.Fatal(err)
		}
		if err := p1.Accept(m, n1, 1, "A"); !errors.Is(err, ErrNoMajority) {
			t.Fatalf("p1 accept %v: want refusal", n1)
		}
		n1 = p1.NextBallot(n2)
		if _, _, err := p1.Prepare(m, n1, 1); err != nil {
			t.Fatal(err)
		}
		if err := p2.Accept(m, n2, 1, "B"); !errors.Is(err, ErrNoMajority) {
			t.Fatalf("p2 accept %v: want refusal", n2)
		}
	}
	for i, a := range m.acceptors {
		if len(a.Log) != 0 {
			t.Fatalf("acceptor %d accepted %v", i, a.Log)
		}
	}
}

func TestStableLeaderSkipsPhaseOne(t *testing.T) {
	// Basic Paxos: both phases for each of five values.
	basic := newMemory(3)
	p := &Proposer{ID: 1, Acceptors: 3}
	for instance := 1; instance <= 5; instance++ {
		if _, err := p.Propose(basic, instance, "v"); err != nil {
			t.Fatal(err)
		}
	}
	// Multi-Paxos: phase 1 once for every instance from 1 on, then phase 2 per value.
	multi := newMemory(3)
	leader := &Proposer{ID: 1, Acceptors: 3}
	n := leader.NextBallot(Ballot{})
	if _, _, err := leader.Prepare(multi, n, 1); err != nil {
		t.Fatal(err)
	}
	for instance := 1; instance <= 5; instance++ {
		if err := leader.Accept(multi, n, instance, "v"); err != nil {
			t.Fatal(err)
		}
	}
	if basic.trips != 30 || multi.trips != 18 {
		t.Fatalf("round trips basic %d multi %d; want 30 and 18", basic.trips, multi.trips)
	}
}
