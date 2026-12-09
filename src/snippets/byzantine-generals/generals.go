// Package byzantine implements the algorithms of Lamport, Shostak and Pease, "The Byzantine
// Generals Problem" (1982): a commanding general sends an order to n-1 lieutenants, some generals
// may be traitors, and the loyal lieutenants must satisfy
//
//	IC1. All loyal lieutenants obey the same order.
//	IC2. If the commanding general is loyal, every loyal lieutenant obeys the order he sends.
//
// OM(m) uses oral messages, whose content the sender controls fully; it works with more than 3m
// generals and at most m traitors. SM(m) uses signed messages that a traitor cannot forge and
// works for any number of generals. A missing message counts as RETREAT, as in the paper.
//
// A traitor's behaviour is a Liar: given the path of generals a value went through (the sender
// last) and the receiver, it returns what the traitor sends. Enumerate tries every Liar.
package byzantine

import (
	"fmt"
	"strings"
)

// Order is what a general sends or obeys.
type Order int8

const (
	Retreat Order = 0
	Attack  Order = 1
	Missing Order = 2 // nothing was sent
)

func (o Order) String() string {
	return [...]string{"retreat", "attack", "missing"}[o]
}

// Liar decides what a traitor sends: path ends with the traitor, honest is what a loyal general
// in its place would send.
type Liar func(path []int8, to int8, honest Order) Order

// Result is what each lieutenant obeys and how many messages were sent.
type Result struct {
	Obeys    map[int8]Order
	Messages int
}

// Majority is the paper's first choice: the value held by a strict majority, else RETREAT.
func Majority(values []Order) Order {
	attack := 0
	for _, v := range values {
		if v == Attack {
			attack++
		}
	}
	if 2*attack > len(values) {
		return Attack
	}
	return Retreat
}

func received(o Order) Order {
	if o == Missing {
		return Retreat
	}
	return o
}

// OM runs Algorithm OM(m) with generals 0..n-1, general 0 commanding with order.
func OM(m, n int, order Order, traitors map[int8]bool, lie Liar) Result {
	lieutenants := make([]int8, 0, n-1)
	for i := 1; i < n; i++ {
		lieutenants = append(lieutenants, int8(i))
	}
	r := Result{}
	r.Obeys = om(m, 0, lieutenants, order, nil, traitors, lie, &r.Messages)
	return r
}

// om returns, for each lieutenant, the value it uses for commander's order.
func om(m int, commander int8, lieutenants []int8, value Order, path []int8,
	traitors map[int8]bool, lie Liar, messages *int) map[int8]Order {
	path = append(append([]int8{}, path...), commander)
	// Step 1: the commander sends his value to every lieutenant.
	got := make(map[int8]Order, len(lieutenants))
	for _, l := range lieutenants {
		sent := value
		if traitors[commander] {
			sent = lie(path, l, value)
		}
		if sent != Missing {
			*messages++
		}
		got[l] = received(sent)
	}
	if m == 0 {
		return got
	}
	// Step 2: each lieutenant i acts as commander in OM(m-1) to send v_i to the others.
	relayed := make(map[int8]map[int8]Order, len(lieutenants)) // relayed[i][j]: j's value from i
	for _, i := range lieutenants {
		others := make([]int8, 0, len(lieutenants)-1)
		for _, j := range lieutenants {
			if j != i {
				others = append(others, j)
			}
		}
		relayed[i] = om(m-1, i, others, got[i], path, traitors, lie, messages)
	}
	// Step 3: each lieutenant uses the majority of its own value and the values relayed to it.
	out := make(map[int8]Order, len(lieutenants))
	for _, j := range lieutenants {
		values := make([]Order, 0, len(lieutenants))
		for _, i := range lieutenants {
			if i == j {
				values = append(values, got[j])
			} else {
				values = append(values, relayed[i][j])
			}
		}
		out[j] = Majority(values)
	}
	return out
}

// Verdict says which interactive consistency conditions a run broke.
type Verdict struct{ IC1, IC2 bool }

// Check judges the loyal lieutenants' orders against IC1 and IC2.
func Check(obeys map[int8]Order, order Order, traitors map[int8]bool) Verdict {
	var v Verdict
	first := Missing
	for l, o := range obeys {
		if traitors[l] {
			continue
		}
		if first == Missing {
			first = o
		} else if o != first {
			v.IC1 = true
		}
		if !traitors[0] && o != order {
			v.IC2 = true
		}
	}
	return v
}

// Tally is the outcome of many traitor strategies.
type Tally struct {
	Strategies, Broken, IC1Broken, IC2Broken int
	// Example describes the first strategy that broke a condition.
	Example string
}

// Slot is one message a traitor sends: the path (sender last) and the receiver.
type Slot struct {
	Path []int8
	To   int8
}

func (s Slot) String() string {
	parts := make([]string, len(s.Path))
	for i, g := range s.Path {
		parts[i] = fmt.Sprint(g)
	}
	return strings.Join(parts, ">") + fmt.Sprintf(">%d", s.To)
}

func slotKey(path []int8, to int8) string { return Slot{Path: path, To: to}.String() }

// Slots lists every message the traitors send in one OM(m) run, in the order they are sent.
func Slots(m, n int, traitors map[int8]bool) []Slot {
	var slots []Slot
	OM(m, n, Attack, traitors, func(path []int8, to int8, honest Order) Order {
		slots = append(slots, Slot{Path: append([]int8{}, path...), To: to})
		return honest
	})
	return slots
}

// Enumerate runs OM(m) for both orders of a loyal or traitorous commander and every assignment
// of attack, retreat or missing to every message the traitors send.
func Enumerate(m, n int, traitors map[int8]bool) Tally {
	slots := Slots(m, n, traitors)
	orders := []Order{Attack, Retreat}
	if traitors[0] {
		orders = []Order{Attack} // a traitorous commander's own order plays no part
	}
	total := 1
	for range slots {
		total *= 3
	}
	var t Tally
	for _, order := range orders {
		for code := 0; code < total; code++ {
			choice := map[string]Order{}
			c := code
			for _, s := range slots {
				choice[s.String()] = Order(c % 3)
				c /= 3
			}
			lie := func(path []int8, to int8, _ Order) Order { return choice[slotKey(path, to)] }
			r := OM(m, n, order, traitors, lie)
			t.add(r.Obeys, order, traitors, func() string {
				var b strings.Builder
				fmt.Fprintf(&b, "order=%s", order)
				for _, s := range slots {
					fmt.Fprintf(&b, " %s:%s", s, choice[s.String()])
				}
				fmt.Fprintf(&b, " obeys=%v", r.Obeys)
				return b.String()
			})
		}
	}
	return t
}

func (t *Tally) add(obeys map[int8]Order, order Order, traitors map[int8]bool, describe func() string) {
	t.Strategies++
	v := Check(obeys, order, traitors)
	if v.IC1 || v.IC2 {
		t.Broken++
		if t.Example == "" {
			t.Example = describe()
		}
	}
	if v.IC1 {
		t.IC1Broken++
	}
	if v.IC2 {
		t.IC2Broken++
	}
}

// Sample runs OM(m) against samples random traitor strategies drawn from seed, for a commander
// ordering attack.
func Sample(m, n int, traitors map[int8]bool, samples int, seed uint64) Tally {
	slots := Slots(m, n, traitors)
	state := seed
	next := func() Order {
		state += 0x9e3779b97f4a7c15
		z := state
		z = (z ^ z>>30) * 0xbf58476d1ce4e5b9
		z = (z ^ z>>27) * 0x94d049bb133111eb
		z ^= z >> 31
		return Order(z % 3)
	}
	var t Tally
	for s := 0; s < samples; s++ {
		choice := make(map[string]Order, len(slots))
		for _, slot := range slots {
			choice[slot.String()] = next()
		}
		lie := func(path []int8, to int8, _ Order) Order { return choice[slotKey(path, to)] }
		r := OM(m, n, Attack, traitors, lie)
		t.add(r.Obeys, Attack, traitors, func() string { return fmt.Sprintf("sample %d", s) })
	}
	return t
}

// OMMessages is the number of messages OM(m) sends with n generals and no traitor:
// (n-1) + (n-1)(n-2) + ... + (n-1)(n-2)...(n-m-1).
func OMMessages(m, n int) int {
	total, term := 0, 1
	for k := 0; k <= m; k++ {
		term *= n - 1 - k
		total += term
	}
	return total
}
