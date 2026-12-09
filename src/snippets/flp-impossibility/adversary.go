package flp

// Trace is what a scheduler did in one run.
type Trace struct {
	Events []Event
	// Rounds every live process finished.
	Rounds int
	// Decided is true once every live process decided.
	Decided bool
	// AllBivalent: every configuration on the way was bivalent (KeepBivalent only).
	AllBivalent bool
	// MaxWait is the most steps a process that could act waited for its turn.
	MaxWait int
	// Final is the last configuration.
	Final Config
}

func minRound(c Config) int {
	r := 1 << 30
	for _, p := range c.Procs {
		if !p.Crashed {
			r = min(r, int(p.Round))
		}
	}
	return r
}

func allDecided(c Config) bool {
	for _, p := range c.Procs {
		if !p.Crashed && p.Decided == Unknown {
			return false
		}
	}
	return true
}

// fair orders the enabled steps: the process that has been able to act longest goes first, and
// for one process a step that uses more messages goes first.
func fair(events []Event, readySince map[int8]int) []Event {
	out := make([]Event, 0, len(events))
	for _, e := range events {
		if e.Kind == Step {
			out = append(out, e)
		}
	}
	less := func(a, b Event) bool {
		if readySince[a.Proc] != readySince[b.Proc] {
			return readySince[a.Proc] < readySince[b.Proc]
		}
		if a.Proc != b.Proc {
			return a.Proc < b.Proc
		}
		return bits(a.From) > bits(b.From)
	}
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && less(out[j], out[j-1]); j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out
}

// KeepBivalent runs the scheduler of the FLP proof forward: at every step it takes, in fair
// order, the first step that leaves the configuration bivalent, judged by exploring lookahead
// rounds ahead. Nobody crashes. It stops after steps events.
func (pr Protocol) KeepBivalent(c Config, steps int, lookahead int8) Trace {
	pr.AllowCrash = false
	readySince := map[int8]int{}
	t := Trace{AllBivalent: pr.Valence(c, lookahead) == 3}
	for step := 0; step < steps; step++ {
		events := pr.Enabled(c)
		for _, e := range events {
			if _, ok := readySince[e.Proc]; !ok {
				readySince[e.Proc] = step
			}
		}
		order := fair(events, readySince)
		if len(order) == 0 {
			break
		}
		chosen, kept := order[0], false
		for _, e := range order {
			if pr.Valence(pr.Apply(c, e), lookahead) == 3 {
				chosen, kept = e, true
				break
			}
		}
		if !kept {
			t.AllBivalent = false
		}
		t.MaxWait = max(t.MaxWait, step-readySince[chosen.Proc])
		delete(readySince, chosen.Proc)
		c = pr.Apply(c, chosen)
		t.Events = append(t.Events, chosen)
	}
	t.Final, t.Rounds, t.Decided = c, minRound(c)-1, allDecided(c)
	return t
}

// Split is a scheduler that never sees a coin before it is flipped: it lets the process that has
// waited longest act as soon as it may, handing it one message that disagrees with what it sent
// when there is one. It stops when every live process decided or after maxRounds rounds.
func (pr Protocol) Split(c Config, maxRounds int) Trace {
	t := Trace{}
	readySince := map[int8]int{}
	for step := 0; minRound(c) <= maxRounds && !allDecided(c); step++ {
		events := pr.Enabled(c)
		for _, e := range events {
			if _, ok := readySince[e.Proc]; !ok {
				readySince[e.Proc] = step
			}
		}
		order := fair(events, readySince)
		if len(order) == 0 {
			break
		}
		chosen := order[0]
		if !pr.Timely {
			p := c.Procs[chosen.Proc]
			var pickFrom uint8
			for _, m := range c.Net {
				if m.To == chosen.Proc && m.Round == p.Round && m.Phase == p.Phase {
					if pickFrom == 0 || (m.V != p.Sent && c.Procs[chosen.Proc].Sent == valueFrom(c, chosen.Proc, pickFrom)) {
						pickFrom = 1 << m.From
					}
				}
			}
			chosen.From = pickFrom
		}
		t.MaxWait = max(t.MaxWait, step-readySince[chosen.Proc])
		delete(readySince, chosen.Proc)
		c = pr.Apply(c, chosen)
		t.Events = append(t.Events, chosen)
	}
	t.Final, t.Decided = c, allDecided(c)
	t.Rounds = minRound(c) - 1
	return t
}

// valueFrom is the value of the in-flight message to i from the single sender in from.
func valueFrom(c Config, i int8, from uint8) Value {
	p := c.Procs[i]
	for _, m := range c.Net {
		if m.To == i && m.Round == p.Round && m.Phase == p.Phase && from&(1<<m.From) != 0 {
			return m.V
		}
	}
	return Unknown
}
