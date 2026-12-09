package chain

import (
	"math"
	"testing"
)

var svc = Service{Availability: 0.999, BaseMs: 5, JitterMs: 2, SlowRate: 0.004, SlowMs: 100}

func TestChainAvailabilityIsTheProduct(t *testing.T) {
	for _, k := range []int{1, 2, 4, 8} {
		r := Run(svc, 1, Chain, k, 100_000, 1000)
		got := float64(r.OK) / float64(r.Requests)
		want := math.Pow(svc.Availability, float64(k))
		if math.Abs(got-want) > 0.001 {
			t.Fatalf("k=%d: success %.5f, a^k %.5f", k, got, want)
		}
	}
}

func TestChainAddsLatencyAndTail(t *testing.T) {
	one := Run(svc, 1, Chain, 1, 100_000, 1000)
	eight := Run(svc, 1, Chain, 8, 100_000, 1000)
	if eight.P50Ms < 7*one.P50Ms || eight.P99Ms < svc.SlowMs {
		t.Fatalf("k=1 %+v, k=8 %+v", one, eight)
	}
}

func TestFanoutCutsTheMedianButNotFailures(t *testing.T) {
	chain := Run(svc, 1, Chain, 8, 100_000, 1000)
	fan := Run(svc, 1, Fanout, 8, 100_000, 1000)
	if fan.OK != chain.OK {
		t.Fatalf("same draws, same failures expected: chain %d, fan-out %d", chain.OK, fan.OK)
	}
	if fan.P50Ms > chain.P50Ms/3 || fan.P99Ms < svc.SlowMs {
		t.Fatalf("chain %+v, fan-out %+v", chain, fan)
	}
}

func TestAsyncAnswersDoNotDependOnK(t *testing.T) {
	for _, k := range []int{2, 4, 8} {
		r := Run(svc, 1, Async, k, 100_000, 1000)
		got := float64(r.OK) / float64(r.Requests)
		if math.Abs(got-svc.Availability*svc.Availability) > 0.001 || r.P99Ms > 2*(svc.BaseMs+svc.JitterMs) {
			t.Fatalf("k=%d: %+v", k, r)
		}
		if r.Retried == 0 || r.MaxLagMs < 1000 {
			t.Fatalf("k=%d: consumers should retry some steps later: %+v", k, r)
		}
	}
}

func TestFailedHopStopsTheChain(t *testing.T) {
	down := Service{Availability: 0, BaseMs: 5}
	r := Request(down, NewRng(1), Chain, 4, 1000)
	if r.OK || r.Ms != 5 {
		t.Fatalf("the first hop fails and answers after its own work: %+v", r)
	}
}

func TestSeedReplays(t *testing.T) {
	if Run(svc, 7, Chain, 4, 10_000, 1000) != Run(svc, 7, Chain, 4, 10_000, 1000) {
		t.Fatal("same seed, different report")
	}
}
