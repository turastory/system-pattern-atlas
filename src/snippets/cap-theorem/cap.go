// Package captheorem replicates one counter on a few replicas and lets a network partition split
// them. What a replica does when its side of the partition has no majority is the CAP choice:
//   - CP: answer only with a majority on its side (the minority side answers nothing).
//   - APLastWriterWins: answer from local state; on heal keep the state with the latest stamp,
//     which drops the increments of the other side ("last writer wins" ignores some updates).
//   - APMerge: answer from local state; each replica counts its own increments and heal adds the
//     counts up (a grow-only counter, a CRDT), so no acknowledged increment is lost.
//
// Messages inside one side arrive at once; messages across the partition are lost. Same model as
// capCounter.ts in this folder.
//
// Gilbert and Lynch, "Brewer's Conjecture and the Feasibility of Consistent, Available,
// Partition-Tolerant Web Services" (2002): https://www.comp.nus.edu.sg/~gilbert/pubs/BrewersConjecture-SigAct.pdf
package captheorem

// Mode is what a replica does with a request.
type Mode int

const (
	CP Mode = iota
	APLastWriterWins
	APMerge
)

type replica struct {
	value  int
	stamp  int64
	origin int
	counts []int // increments per origin replica, used by APMerge
}

// Cluster is one counter on len(replicas) replicas.
type Cluster struct {
	mode     Mode
	side     []int
	replicas []replica
}

// New returns n connected replicas at 0.
func New(n int, mode Mode) *Cluster {
	c := &Cluster{mode: mode, side: make([]int, n), replicas: make([]replica, n)}
	for i := range c.replicas {
		c.replicas[i].counts = make([]int, n)
	}
	return c
}

// Partition splits the replicas into the given groups; replicas left out form one more group.
func (c *Cluster) Partition(groups ...[]int) {
	for i := range c.side {
		c.side[i] = len(groups)
	}
	for g, members := range groups {
		for _, r := range members {
			c.side[r] = g
		}
	}
}

// Heal reconnects every replica and reconciles their states.
func (c *Cluster) Heal() {
	for i := range c.side {
		c.side[i] = 0
	}
	c.sync(0)
}

// HasMajority reports whether replica r reaches more than half of the replicas.
func (c *Cluster) HasMajority(r int) bool {
	return 2*len(c.reachable(r)) > len(c.replicas)
}

// Increment adds one through replica r at time now. It returns false when r doesn't answer.
func (c *Cluster) Increment(r int, now int64) bool {
	if c.mode == CP && !c.HasMajority(r) {
		return false
	}
	local := &c.replicas[r]
	switch c.mode {
	case APMerge:
		local.counts[r]++
	default:
		local.value, local.stamp, local.origin = local.value+1, now, r
	}
	c.sync(r)
	return true
}

// Read returns the value replica r answers with, or false when it doesn't answer.
func (c *Cluster) Read(r int) (int, bool) {
	if c.mode == CP && !c.HasMajority(r) {
		return 0, false
	}
	return c.valueOf(r), true
}

func (c *Cluster) valueOf(r int) int {
	if c.mode != APMerge {
		return c.replicas[r].value
	}
	sum := 0
	for _, n := range c.replicas[r].counts {
		sum += n
	}
	return sum
}

func (c *Cluster) reachable(r int) []int {
	var out []int
	for i, s := range c.side {
		if s == c.side[r] {
			out = append(out, i)
		}
	}
	return out
}

// sync makes every replica on r's side hold the reconciled state of that side.
func (c *Cluster) sync(r int) {
	side := c.reachable(r)
	best := c.replicas[side[0]]
	counts := make([]int, len(c.replicas))
	for _, i := range side {
		s := c.replicas[i]
		if s.stamp > best.stamp || (s.stamp == best.stamp && s.origin > best.origin) {
			best = s
		}
		for o, n := range s.counts {
			counts[o] = max(counts[o], n)
		}
	}
	for _, i := range side {
		c.replicas[i].value, c.replicas[i].stamp, c.replicas[i].origin = best.value, best.stamp, best.origin
		copy(c.replicas[i].counts, counts)
	}
}

// Kind is what a client asked for.
type Kind int

const (
	Inc Kind = iota
	Get
)

// Op is one request in a history. The requests don't overlap in time, so the only order a
// linearizable counter may take is the order of the history.
type Op struct {
	Kind     Kind
	Replica  int
	Answered bool
	Value    int // what a read returned
}

// Report is what Check found.
type Report struct {
	Requests, Answered int
	Acked              int // answered increments
	StaleReads         int // answered reads that missed an acknowledged increment
	Lost               int // acknowledged increments missing from the final value
}

// Check replays a history of non-overlapping requests against one sequential counter: every
// answered read must return the number of increments acknowledged before it. final is the value
// all replicas hold after the partition healed.
func Check(history []Op, final int) Report {
	var r Report
	for _, op := range history {
		r.Requests++
		if !op.Answered {
			continue
		}
		r.Answered++
		switch op.Kind {
		case Inc:
			r.Acked++
		case Get:
			if op.Value != r.Acked {
				r.StaleReads++
			}
		}
	}
	r.Lost = r.Acked - final
	return r
}
