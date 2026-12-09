package byzantine

// Signed is an order with the chain of generals who signed it, the commander first.
type Signed struct {
	Order Order
	Chain []int8
}

// SignedTraitor is what traitors may do when signatures can't be forged: a traitorous commander
// picks which signed orders each lieutenant gets (none, one or both), and a traitorous
// lieutenant picks which of the signed messages it holds to pass on. Nobody can make a message
// carrying a loyal general's signature that the general did not sign.
type SignedTraitor struct {
	Sends  func(to int8) []Order
	Relays func(msg Signed, to int8) bool
}

// SM runs Algorithm SM(m) with generals 0..n-1, general 0 commanding with order. Each lieutenant
// i keeps the set V_i of orders it saw properly signed and obeys choice(V_i): the order if V_i
// holds exactly one, otherwise RETREAT.
func SM(m, n int, order Order, traitors map[int8]bool, tr SignedTraitor) Result {
	type delivery struct {
		msg Signed
		to  int8
	}
	var queue []delivery
	r := Result{Obeys: map[int8]Order{}}
	send := func(msg Signed, to int8) {
		r.Messages++
		queue = append(queue, delivery{msg, to})
	}
	for to := int8(1); to < int8(n); to++ {
		orders := []Order{order}
		if traitors[0] {
			orders = tr.Sends(to)
		}
		for _, o := range orders {
			send(Signed{Order: o, Chain: []int8{0}}, to)
		}
	}
	seen := make([][2]bool, n) // seen[i][order]
	for len(queue) > 0 {
		d := queue[0]
		queue = queue[1:]
		if seen[d.to][d.msg.Order] {
			continue // step (2): an order already in V_i is ignored
		}
		seen[d.to][d.msg.Order] = true
		k := len(d.msg.Chain) - 1 // lieutenants' signatures on it
		if k >= m && !traitors[d.to] {
			continue
		}
		chain := append(append([]int8{}, d.msg.Chain...), d.to)
		for to := int8(1); to < int8(n); to++ {
			if to == d.to || contains(d.msg.Chain, to) {
				continue
			}
			if traitors[d.to] && !tr.Relays(d.msg, to) {
				continue
			}
			send(Signed{Order: d.msg.Order, Chain: chain}, to)
		}
	}
	for i := int8(1); i < int8(n); i++ {
		switch {
		case seen[i][Attack] && !seen[i][Retreat]:
			r.Obeys[i] = Attack
		default:
			r.Obeys[i] = Retreat
		}
	}
	return r
}

func contains(chain []int8, g int8) bool {
	for _, c := range chain {
		if c == g {
			return true
		}
	}
	return false
}

// EnumerateSM1 runs SM(1) with n generals and one traitor against every strategy: a traitorous
// commander sends each lieutenant any subset of {attack, retreat}; a traitorous lieutenant passes
// on or holds back the signed order it got, separately for each other lieutenant.
func EnumerateSM1(n int, traitor int8) Tally {
	traitors := map[int8]bool{traitor: true}
	var t Tally
	if traitor == 0 {
		lieutenants := n - 1
		total := 1 << (2 * lieutenants)
		for code := 0; code < total; code++ {
			tr := SignedTraitor{Sends: func(to int8) []Order {
				bitsFor := code >> (2 * (int(to) - 1)) & 3
				var out []Order
				if bitsFor&1 != 0 {
					out = append(out, Attack)
				}
				if bitsFor&2 != 0 {
					out = append(out, Retreat)
				}
				return out
			}}
			r := SM(1, n, Attack, traitors, tr)
			t.add(r.Obeys, Attack, traitors, func() string { return "commander" })
		}
		return t
	}
	others := n - 2
	for _, order := range []Order{Attack, Retreat} {
		for code := 0; code < 1<<others; code++ {
			tr := SignedTraitor{Relays: func(_ Signed, to int8) bool {
				idx := int(to) - 1
				if to > traitor {
					idx--
				}
				return code>>idx&1 != 0
			}}
			r := SM(1, n, order, traitors, tr)
			t.add(r.Obeys, order, traitors, func() string { return "lieutenant" })
		}
	}
	return t
}
