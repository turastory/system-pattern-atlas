// Package conwayslaw checks a codebase against Conway's law the way conway.ts does: it maps each
// module to the team that owns it with CODEOWNERS rules, lists the module dependencies that
// cross a team boundary, and flags the ones between two teams that have no channel to agree an
// interface on.
//
// Conway (1968): if two subsystems communicate, the groups that designed them must have
// negotiated an interface, so the system's graph maps onto the organization's communication
// graph. A dependency between teams with no channel is where that mapping fails today.
//
// PropagationCost is the measure MacCormack, Rusnak and Baldwin used to compare the coupling of
// products built by different organizations: the share of (module, module) pairs, including each
// module with itself, where the first depends on the second directly or through a chain.
package conwayslaw

import (
	"path"
	"slices"
	"strings"
)

// Rule is one CODEOWNERS line reduced to a directory prefix and a team. Later rules win, as in
// GitHub's CODEOWNERS.
type Rule struct {
	Pattern string // "*" or a directory such as "/catalog/"
	Team    string
}

// OwnerOf returns the team of the last rule that matches modulePath, or "" when none does.
func OwnerOf(rules []Rule, modulePath string) string {
	p := "/" + strings.Trim(path.Clean("/"+modulePath), "/") + "/"
	owner := ""
	for _, r := range rules {
		if r.Pattern == "*" || strings.HasPrefix(p, r.Pattern) {
			owner = r.Team
		}
	}
	return owner
}

// Edge is a dependency: From calls or imports To.
type Edge struct{ From, To string }

// Pair is a channel between two teams, in either order.
type Pair struct{ A, B string }

// Report lists the dependencies that cross team boundaries.
type Report struct {
	Internal    int    // dependencies inside one team
	CrossTeam   []Edge // dependencies between two teams that have a channel
	Unchanneled []Edge // dependencies between two teams that have none
	Unowned     []string
}

// Check classifies every dependency by the teams that own its two ends.
func Check(rules []Rule, deps []Edge, channels []Pair) Report {
	talk := map[Pair]bool{}
	for _, c := range channels {
		talk[c] = true
		talk[Pair{c.B, c.A}] = true
	}
	var r Report
	seen := map[string]bool{}
	for _, d := range deps {
		a, b := OwnerOf(rules, d.From), OwnerOf(rules, d.To)
		for _, m := range []struct{ module, team string }{{d.From, a}, {d.To, b}} {
			if m.team == "" && !seen[m.module] {
				seen[m.module] = true
				r.Unowned = append(r.Unowned, m.module)
			}
		}
		switch {
		case a == b:
			r.Internal++
		case talk[Pair{a, b}]:
			r.CrossTeam = append(r.CrossTeam, d)
		default:
			r.Unchanneled = append(r.Unchanneled, d)
		}
	}
	return r
}

// PropagationCost is the density of the visibility matrix of the modules: reachable pairs,
// counting each module as reaching itself, divided by the number of modules squared.
func PropagationCost(modules []string, deps []Edge) float64 {
	if len(modules) == 0 {
		return 0
	}
	next := map[string][]string{}
	for _, d := range deps {
		next[d.From] = append(next[d.From], d.To)
	}
	reachable := 0
	for _, m := range modules {
		seen := map[string]bool{m: true}
		stack := []string{m}
		for len(stack) > 0 {
			cur := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			for _, n := range next[cur] {
				if !seen[n] && slices.Contains(modules, n) {
					seen[n] = true
					stack = append(stack, n)
				}
			}
		}
		reachable += len(seen)
	}
	return float64(reachable) / float64(len(modules)*len(modules))
}
