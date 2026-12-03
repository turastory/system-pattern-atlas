package concurrencylimit

import (
	"testing"
	"time"
)

var epoch = time.Unix(0, 0)

func at(ms int) time.Time { return epoch.Add(time.Duration(ms) * time.Millisecond) }

func ms(n int) time.Duration { return time.Duration(n) * time.Millisecond }

func TestLimiterRejectsOverTheLimit(t *testing.T) {
	l := New(NewAIMD(2, 2, 10, 0.9, 5*time.Second))
	a, ok1 := l.Acquire(at(0))
	_, ok2 := l.Acquire(at(0))
	_, ok3 := l.Acquire(at(0))
	if !ok1 || !ok2 || ok3 {
		t.Fatalf("acquire = %v %v %v, want true true false", ok1, ok2, ok3)
	}
	l.Release(a, at(10), false)
	if got := l.Limit(); got != 3 {
		t.Fatalf("limit after a fast request with 1 of 2 in flight = %d, want 3", got)
	}
}

func TestAIMDBacksOffOnDropAndTimeout(t *testing.T) {
	a := NewAIMD(100, 20, 200, 0.9, 5*time.Second)
	a.OnSample(Sample{RTT: ms(10), Inflight: 80, Dropped: true}, at(0))
	a.OnSample(Sample{RTT: 6 * time.Second, Inflight: 80}, at(0))
	if a.Limit() != 81 {
		t.Fatalf("limit = %v, want 81", a.Limit())
	}
}

func window(g *Gradient, end int, rtt int, inflight int) {
	g.OnSample(Sample{RTT: ms(rtt), Inflight: inflight}, at(end-100))
	g.OnSample(Sample{RTT: ms(rtt), Inflight: inflight}, at(end))
}

func TestGradientFollowsLatency(t *testing.T) {
	g := NewGradient(40, 4, 200, 1, 100*time.Millisecond, 0)
	window(g, 100, 50, 40)
	if g.Limit() != 46 {
		t.Fatalf("limit with no queue = %v, want 46", g.Limit())
	}
	window(g, 200, 100, 46)
	if g.Limit() != 46*0.5+6 {
		t.Fatalf("limit with latency doubled = %v, want 29", g.Limit())
	}
}

func TestGradientProbeMeasuresAgain(t *testing.T) {
	g := NewGradient(36, 4, 200, 1, 100*time.Millisecond, 3)
	window(g, 100, 50, 36)
	window(g, 200, 100, 42)
	window(g, 300, 100, 40)
	if g.MinRTT != 0 || g.Limit() != 5 {
		t.Fatalf("after probe minRTT = %v limit = %v, want 0 and 5", g.MinRTT, g.Limit())
	}
	window(g, 400, 100, 5)
	if g.MinRTT != ms(100) || g.Limit() != 9 {
		t.Fatalf("after one window minRTT = %v limit = %v, want 100ms and 9", g.MinRTT, g.Limit())
	}
}
