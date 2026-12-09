package byzantine

// The paper's argument for three generals, made exhaustive for one round of relaying: the
// commander sends to lieutenants 1 and 2, each lieutenant tells the other what it received, and
// each decides by its own rule from the pair (from the commander, from the other lieutenant).

// Rule is a lieutenant's decision table: bit 3*fromCommander+relayed set means attack.
type Rule uint16

// Rules is the number of possible rules: 9 inputs, each mapped to attack or retreat.
const Rules = 1 << 9

// Obey looks up the rule.
func (r Rule) Obey(fromCommander, relayed Order) Order {
	return Order(r >> (3*int(fromCommander) + int(relayed)) & 1)
}

// Fault limits what the one faulty general may do.
type Fault int8

const (
	Byzantine Fault = iota // send anything, or nothing
	Crash                  // send the honest value, or nothing
)

type oneRound struct {
	order    Order
	traitor  int8
	toL1     Order // commander's messages, when the commander is the faulty one
	toL2     Order
	relayBad Order // the faulty lieutenant's relay
}

func (f Fault) options(honest Order) []Order {
	if f == Crash {
		return []Order{honest, Missing}
	}
	return []Order{Attack, Retreat, Missing}
}

// OneRoundStrategies lists what the single faulty general may do.
func OneRoundStrategies(f Fault) []oneRound {
	var out []oneRound
	for _, order := range []Order{Attack, Retreat} {
		// A lying commander's choices don't depend on his order, so list them once.
		if f == Crash || order == Attack {
			for _, a := range f.options(order) {
				for _, b := range f.options(order) {
					out = append(out, oneRound{order: order, traitor: 0, toL1: a, toL2: b})
				}
			}
		}
		for _, t := range []int8{1, 2} {
			for _, relay := range f.options(order) {
				out = append(out, oneRound{order: order, traitor: t, relayBad: relay})
			}
		}
	}
	return out
}

func (s oneRound) run(r1, r2 Rule) map[int8]Order {
	toL1, toL2 := s.order, s.order
	if s.traitor == 0 {
		toL1, toL2 = s.toL1, s.toL2
	}
	relay1, relay2 := toL1, toL2 // a loyal lieutenant passes on what it got
	if s.traitor == 1 {
		relay1 = s.relayBad
	}
	if s.traitor == 2 {
		relay2 = s.relayBad
	}
	obeys := map[int8]Order{}
	if s.traitor != 1 {
		obeys[1] = r1.Obey(toL1, relay2)
	}
	if s.traitor != 2 {
		obeys[2] = r2.Obey(toL2, relay1)
	}
	return obeys
}

// SearchRules tries every pair of rules for the two lieutenants against every strategy of one
// faulty general and counts the pairs that keep IC1 and IC2 in all of them.
func SearchRules(f Fault) (pairs, passing int, first [2]Rule) {
	strategies := OneRoundStrategies(f)
	for r1 := Rule(0); r1 < Rules; r1++ {
		for r2 := Rule(0); r2 < Rules; r2++ {
			pairs++
			ok := true
			for _, s := range strategies {
				v := Check(s.run(r1, r2), s.order, map[int8]bool{s.traitor: true})
				if v.IC1 || v.IC2 {
					ok = false
					break
				}
			}
			if ok {
				if passing == 0 {
					first = [2]Rule{r1, r2}
				}
				passing++
			}
		}
	}
	return pairs, passing, first
}
