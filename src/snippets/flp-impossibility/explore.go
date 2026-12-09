package flp

// Report sums up every run Explore found from one configuration.
type Report struct {
	States      int // distinct configurations reached
	Transitions int
	// Bivalent configurations: runs from them can still decide 0 and can still decide 1.
	Bivalent int
	// Valence of the root: bit 1 if some run decides 0, bit 2 if some run decides 1.
	RootValence uint8
	// AgreementBroken counts configurations where two processes decided differently.
	AgreementBroken int
	// Undecided counts the runs' end states (nothing enabled) where nobody decided.
	Undecided int
	// LongestUndecided is the most scheduler steps a run takes from the root with no decision.
	LongestUndecided int
	// LongestBivalent is the most steps a run takes from the root through bivalent configurations.
	LongestBivalent int
}

type node struct {
	succ     []int
	decided  uint8 // Decisions() of the configuration
	reach    uint8 // decisions reachable from it, itself included
	undec    int   // longest undecided run from it, -1 if it has decided
	biv      int   // longest bivalent run from it, -1 if it is not bivalent
	terminal bool
}

// Explore applies every enabled event from root, depth first, until no event is enabled, and
// merges equal configurations. The graph has no cycles: every event moves a process to its next
// phase or crashes one.
func (pr Protocol) Explore(root Config) Report {
	index := map[string]int{}
	var nodes []node
	var r Report
	var visit func(c Config) int
	visit = func(c Config) int {
		key := c.Key()
		if id, ok := index[key]; ok {
			return id
		}
		id := len(nodes)
		index[key] = id
		nodes = append(nodes, node{decided: c.Decisions()})
		if !c.Agreement() {
			r.AgreementBroken++
		}
		events := pr.Enabled(c)
		succ := make([]int, 0, len(events))
		for _, e := range events {
			succ = append(succ, visit(pr.Apply(c, e)))
		}
		n := &nodes[id]
		n.succ, n.terminal = succ, len(succ) == 0
		r.Transitions += len(succ)
		// Children are finished (no cycles), so the values below are final.
		n.reach = n.decided
		n.undec, n.biv = -1, -1
		if n.decided == 0 {
			n.undec = 0
		}
		for _, s := range succ {
			n.reach |= nodes[s].reach
		}
		if n.reach == 3 {
			n.biv = 0
			r.Bivalent++
		}
		for _, s := range succ {
			if n.undec >= 0 && nodes[s].undec >= 0 {
				n.undec = max(n.undec, nodes[s].undec+1)
			}
			if n.biv >= 0 && nodes[s].biv >= 0 {
				n.biv = max(n.biv, nodes[s].biv+1)
			}
		}
		if n.terminal && n.decided == 0 {
			r.Undecided++
		}
		return id
	}
	root0 := visit(root)
	r.States = len(nodes)
	r.RootValence = nodes[root0].reach
	r.LongestUndecided = max(nodes[root0].undec, 0)
	r.LongestBivalent = max(nodes[root0].biv, 0)
	return r
}

// Valence is the set of bits some run from c can still decide, looking ahead rounds rounds past
// the furthest process. Bit 1 stands for 0 and bit 2 for 1; 3 means bivalent.
func (pr Protocol) Valence(c Config, rounds int8) uint8 {
	ahead := pr
	ahead.MaxRound = 0
	for _, p := range c.Procs {
		ahead.MaxRound = max(ahead.MaxRound, p.Round)
	}
	ahead.MaxRound += rounds
	return ahead.Explore(c).RootValence
}
