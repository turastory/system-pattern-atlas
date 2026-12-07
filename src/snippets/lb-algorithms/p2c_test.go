package lbalgorithms

import (
	"math/rand/v2"
	"testing"
)

func backends(names ...string) []*Backend {
	out := make([]*Backend, len(names))
	for i, name := range names {
		out[i] = &Backend{Name: name}
	}
	return out
}

func TestRoundRobinTakesBackendsInTurn(t *testing.T) {
	rr := NewRoundRobin(backends("a", "b", "c"))
	var got []string
	for i := 0; i < 4; i++ {
		b, release := rr.Acquire()
		got = append(got, b.Name)
		release()
	}
	if want := "a b c a"; join(got) != want {
		t.Fatalf("got %s, want %s", join(got), want)
	}
}

func TestP2CNeverPicksTheBusiestOfTwo(t *testing.T) {
	all := backends("a", "b", "c", "d")
	// d is stuck with 9 requests in flight.
	for i := 0; i < 9; i++ {
		all[3].inFlight.Add(1)
	}
	src := rand.New(rand.NewPCG(1, 2))
	p := &P2C{backends: all, IntN: src.IntN}
	for i := 0; i < 1000; i++ {
		b, release := p.Acquire()
		if b.Name == "d" {
			t.Fatal("picked the busiest backend")
		}
		release()
	}
}

// A slow backend finishes one request for every five the others finish. Round robin keeps
// sending it a quarter of the requests, more than it can finish, so its queue grows; P2C
// sends it fewer.
func TestP2CKeepsTheSlowBackendShort(t *testing.T) {
	peak := func(acquire func() (*Backend, func()), all []*Backend) int64 {
		pending := make([][]func(), len(all))
		index := map[*Backend]int{}
		for i, b := range all {
			index[b] = i
		}
		var max int64
		for tick := 0; tick < 4000; tick++ {
			b, release := acquire()
			pending[index[b]] = append(pending[index[b]], release)
			// Fast backends finish one request per tick, the slow one every fifth tick.
			for i := range all {
				if len(pending[i]) > 0 && (i != 3 || tick%5 == 0) {
					pending[i][0]()
					pending[i] = pending[i][1:]
				}
			}
			if v := all[3].InFlight(); v > max {
				max = v
			}
		}
		return max
	}
	rrBackends := backends("a", "b", "c", "slow")
	rr := NewRoundRobin(rrBackends)
	p2cBackends := backends("a", "b", "c", "slow")
	src := rand.New(rand.NewPCG(3, 4))
	p2c := &P2C{backends: p2cBackends, IntN: src.IntN}
	rrPeak, p2cPeak := peak(rr.Acquire, rrBackends), peak(p2c.Acquire, p2cBackends)
	if p2cPeak*10 > rrPeak {
		t.Fatalf("slow backend peak: round robin %d, p2c %d", rrPeak, p2cPeak)
	}
}

func join(names []string) string {
	out := ""
	for i, n := range names {
		if i > 0 {
			out += " "
		}
		out += n
	}
	return out
}
