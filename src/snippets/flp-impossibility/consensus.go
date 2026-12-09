// Package flp is a small model of the setting of the FLP impossibility result (Fischer, Lynch and
// Paterson 1985): three processes that start with a bit each, talk only by messages that may be
// delayed for any finite time, and must agree on a bit although one of them may crash. It is a
// model built for this entry, not a production protocol.
//
// The protocol is a round-based vote in the style of Ben-Or. In each round a process
//  1. broadcasts REPORT(x) and waits for reports from N-F = 2 processes (its own included). If
//     two of them carry the same bit v it broadcasts PROPOSE(v), otherwise PROPOSE(none).
//  2. waits for 2 proposals. Two PROPOSE(v) decide v. One PROPOSE(v) sets x = v. With none, the
//     Rule picks the next x: Keep keeps it, Coordinator takes the round's coordinator's report if
//     it arrived, Coin flips a coin.
//
// Agreement never depends on timing: two different bits can't both get two reports out of three,
// so no round has two different proposals. Termination is what FLP takes away.
//
// The scheduler is the adversary. One step lets one process stop waiting with the messages the
// scheduler chose to hand it; the other messages of that phase reach it later and are ignored, as
// a late message is. Explore tries every choice. Timely models the time after global
// stabilization (Dwork, Lynch and Stockmeyer 1988): the timeout is long enough that a process
// waits for every live process and gives up only on a crashed one.
package flp

import (
	"slices"
	"strings"
)

// N processes, of which F may crash; a process waits for Quorum = N-F messages, its own included.
const (
	N      = 3
	F      = 1
	Quorum = N - F
)

// Value is a bit, the empty proposal, or nothing yet.
type Value int8

const (
	Zero    Value = 0
	One     Value = 1
	None    Value = 2 // PROPOSE(none): no bit had two reports
	Unknown Value = 3 // not received; also "not decided"
	// Conflict marks a process that later saw two proposals for the other bit.
	Conflict Value = 4
)

// Rule picks x when a round ends with no proposal for a bit.
type Rule int8

const (
	Keep Rule = iota
	Coordinator
	Coin
)

// Protocol fixes the rule and how far a run may go.
type Protocol struct {
	Rule Rule
	// MaxRound stops each process after this round, so Explore ends.
	MaxRound int8
	// Seed feeds the coins of Rule Coin.
	Seed uint64
	// Timely: a process stops waiting only once every live process's message is there.
	Timely bool
	// AllowCrash lets the scheduler crash one process at any step.
	AllowCrash bool
}

// Process is one participant's state.
type Process struct {
	Round   int8 // from 1
	Phase   int8 // 1 report, 2 propose, 0 stopped after MaxRound
	X       Value
	Sent    Value // what it broadcast in this phase
	Decided Value // Unknown until it decides
	Crashed bool
	Coord   Value // the round's coordinator's report, kept for phase 2
}

// Message is a REPORT (phase 1) or PROPOSE (phase 2) in flight.
type Message struct {
	Phase, Round, From, To int8
	V                      Value
}

// Config is a global state: every process and the messages in flight, sorted.
type Config struct {
	Procs [N]Process
	Net   []Message
}

// EventKind is what the scheduler does next.
type EventKind int8

const (
	Step  EventKind = iota // Proc stops waiting with the messages from the senders in From
	Crash                  // Proc stops forever
)

// Event is one scheduler choice. From is a bit set of senders (bit j for process j).
type Event struct {
	Kind EventKind
	Proc int8
	From uint8
}

// CoordinatorOf is the process whose report counts in round r under Rule Coordinator.
func CoordinatorOf(round int8) int8 { return (round - 1) % N }

// Initial starts every process in round 1 with its input broadcast.
func Initial(inputs [N]Value) Config {
	var c Config
	for i := range c.Procs {
		c.Procs[i] = Process{Round: 1, Phase: 1, X: inputs[i], Decided: Unknown, Coord: Unknown}
	}
	for i := range c.Procs {
		c.broadcast(int8(i), inputs[i])
	}
	c.sortNet()
	return c
}

func (c *Config) start(i, round int8) {
	p := &c.Procs[i]
	p.Round, p.Phase, p.Coord = round, 1, Unknown
	c.broadcast(i, p.X)
}

func (c *Config) broadcast(from int8, v Value) {
	p := &c.Procs[from]
	p.Sent = v
	for to := int8(0); to < N; to++ {
		q := c.Procs[to]
		m := Message{Phase: p.Phase, Round: p.Round, From: from, To: to, V: v}
		if to == from || q.Crashed || late(q, m) {
			continue // a message that would arrive too late changes nothing
		}
		c.Net = append(c.Net, m)
	}
}

// late reports whether receiver q has already left the phase m belongs to.
func late(q Process, m Message) bool {
	return q.Phase == 0 || m.Round < q.Round || (m.Round == q.Round && m.Phase < q.Phase)
}

func (c *Config) sortNet() {
	slices.SortFunc(c.Net, func(a, b Message) int {
		ka := [4]int8{a.Round, a.Phase, a.From, a.To}
		kb := [4]int8{b.Round, b.Phase, b.From, b.To}
		return slices.Compare(ka[:], kb[:])
	})
}

// Key identifies a configuration for Explore.
func (c Config) Key() string {
	var b strings.Builder
	for _, p := range c.Procs {
		crashed := byte(0)
		if p.Crashed {
			crashed = 1
		}
		b.Write([]byte{byte(p.Round), byte(p.Phase), byte(p.X), byte(p.Sent), byte(p.Decided),
			crashed, byte(p.Coord)})
	}
	for _, m := range c.Net {
		b.Write([]byte{byte(m.Phase), byte(m.Round), byte(m.From), byte(m.To), byte(m.V)})
	}
	return b.String()
}

// Decisions is a bit set: 1 if some process decided 0, 2 if some process decided 1.
func (c Config) Decisions() uint8 {
	var mask uint8
	for _, p := range c.Procs {
		if p.Decided == Zero || p.Decided == One {
			mask |= 1 << p.Decided
		}
	}
	return mask
}

// Agreement holds when no two processes decided different bits and none changed its decision.
func (c Config) Agreement() bool {
	for _, p := range c.Procs {
		if p.Decided == Conflict {
			return false
		}
	}
	return c.Decisions() != 3
}

func (c Config) crashed() bool {
	for _, p := range c.Procs {
		if p.Crashed {
			return true
		}
	}
	return false
}

// waiting returns the bit set of senders whose message for p's current phase is in flight.
func (c Config) waiting(i int8) uint8 {
	p := c.Procs[i]
	var mask uint8
	for _, m := range c.Net {
		if m.To == i && m.Round == p.Round && m.Phase == p.Phase {
			mask |= 1 << m.From
		}
	}
	return mask
}

// Enabled lists the scheduler's choices in a fixed order: steps by process and sender set, then
// crashes.
func (pr Protocol) Enabled(c Config) []Event {
	var out []Event
	for i, p := range c.Procs {
		if p.Crashed || p.Phase == 0 {
			continue
		}
		have := c.waiting(int8(i))
		if pr.Timely {
			var live uint8
			for j, q := range c.Procs {
				if j != i && !q.Crashed {
					live |= 1 << j
				}
			}
			if have&live == live && live != 0 {
				out = append(out, Event{Kind: Step, Proc: int8(i), From: live})
			}
			continue
		}
		for sub := uint8(1); sub < 1<<N; sub++ {
			if sub&have == sub && 1+bits(sub) >= Quorum {
				out = append(out, Event{Kind: Step, Proc: int8(i), From: sub})
			}
		}
	}
	if pr.AllowCrash && !c.crashed() {
		for i, p := range c.Procs {
			if p.Phase != 0 {
				out = append(out, Event{Kind: Crash, Proc: int8(i)})
			}
		}
	}
	return out
}

func bits(x uint8) int {
	n := 0
	for ; x != 0; x &= x - 1 {
		n++
	}
	return n
}

// Apply returns the configuration after e; c is not changed.
func (pr Protocol) Apply(c Config, e Event) Config {
	c.Net = slices.Clone(c.Net)
	switch e.Kind {
	case Step:
		pr.step(&c, e.Proc, e.From)
	case Crash:
		c.Procs[e.Proc].Crashed = true
		c.Net = slices.DeleteFunc(c.Net, func(m Message) bool { return m.To == e.Proc })
	}
	c.sortNet()
	return c
}

func (pr Protocol) step(c *Config, i int8, from uint8) {
	p := &c.Procs[i]
	var got [N]Value
	for j := range got {
		got[j] = Unknown
	}
	got[i] = p.Sent
	for _, m := range c.Net {
		if m.To == i && m.Round == p.Round && m.Phase == p.Phase && from&(1<<m.From) != 0 {
			got[m.From] = m.V
		}
	}
	// The rest of this phase's messages to i arrive late and are ignored.
	round, phase := p.Round, p.Phase
	c.Net = slices.DeleteFunc(c.Net, func(m Message) bool {
		return m.To == i && m.Round == round && m.Phase == phase
	})
	zeros, ones := 0, 0
	for _, v := range got {
		switch v {
		case Zero:
			zeros++
		case One:
			ones++
		}
	}
	if p.Phase == 1 {
		v := None
		if zeros >= Quorum {
			v = Zero
		} else if ones >= Quorum {
			v = One
		}
		p.Coord = got[CoordinatorOf(p.Round)]
		p.Phase = 2
		c.broadcast(i, v)
		return
	}
	switch {
	case zeros >= Quorum || ones >= Quorum:
		v := Zero
		if ones >= Quorum {
			v = One
		}
		switch p.Decided {
		case Unknown:
			p.Decided = v
		case v:
		default:
			p.Decided = Conflict
		}
		p.X = v
	case zeros > 0:
		p.X = Zero
	case ones > 0:
		p.X = One
	default:
		p.X = pr.pick(*p, i)
	}
	if p.Round >= pr.MaxRound {
		p.Phase, p.Sent = 0, Unknown
		return
	}
	c.start(i, p.Round+1)
}

func (pr Protocol) pick(p Process, i int8) Value {
	switch pr.Rule {
	case Coordinator:
		if p.Coord == Zero || p.Coord == One {
			return p.Coord
		}
	case Coin:
		return CoinFlip(pr.Seed, i, p.Round)
	}
	return p.X
}

// CoinFlip is process i's coin in round r: a splitmix64 bit of (seed, i, r).
func CoinFlip(seed uint64, i, round int8) Value {
	z := seed ^ uint64(i)<<32 ^ uint64(uint8(round))
	z += 0x9e3779b97f4a7c15
	z = (z ^ z>>30) * 0xbf58476d1ce4e5b9
	z = (z ^ z>>27) * 0x94d049bb133111eb
	z ^= z >> 31
	return Value(z & 1)
}
