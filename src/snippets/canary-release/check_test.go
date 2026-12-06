package canaryrelease

import (
	"math/rand/v2"
	"testing"
	"time"
)

var rule = Rule{MinRequests: 50, MaxErrorRate: 0.03, MaxP99: 100 * time.Millisecond}

func window(requests, errors int, latency time.Duration) Window {
	var w Window
	for i := range requests {
		w.Add(i < errors, latency)
	}
	return w
}

func TestWaitsForTheMinimumSample(t *testing.T) {
	// 5 errors in 10 requests is 50%, but 10 requests are too few to judge.
	if v, _ := Judge(window(10, 5, time.Millisecond), rule); v != Wait {
		t.Fatalf("got %v, want wait", v)
	}
}

func TestRollsBackOnErrorRate(t *testing.T) {
	if v, why := Judge(window(100, 4, time.Millisecond), rule); v != Rollback {
		t.Fatalf("got %v (%s), want rollback", v, why)
	}
	if v, _ := Judge(window(100, 3, time.Millisecond), rule); v != Keep {
		t.Fatalf("3%% is not over a 3%% limit, got %v", v)
	}
}

func TestRollsBackOnLatencyWithoutErrors(t *testing.T) {
	if v, why := Judge(window(60, 0, 150*time.Millisecond), rule); v != Rollback {
		t.Fatalf("got %v (%s), want rollback", v, why)
	}
	errorsOnly := Rule{MinRequests: 50, MaxErrorRate: 0.03}
	if v, _ := Judge(window(60, 0, 150*time.Millisecond), errorsOnly); v != Keep {
		t.Fatalf("an error-rate rule cannot see a latency regression, got %v", v)
	}
}

func TestPercentileIsNearestRank(t *testing.T) {
	var lat []time.Duration
	for i := 1; i <= 100; i++ {
		lat = append(lat, time.Duration(i)*time.Millisecond)
	}
	if got := Percentile(lat, 0.99); got != 99*time.Millisecond {
		t.Fatalf("p99 = %v", got)
	}
	if got := Percentile(lat, 0.5); got != 50*time.Millisecond {
		t.Fatalf("p50 = %v", got)
	}
}

// A healthy canary with a 1% error rate, judged at the first moment it has MinRequests answers.
// With a small minimum the check rolls it back far more often than with a large one.
func TestSmallSamplesRaiseFalseRollbacks(t *testing.T) {
	r := rand.New(rand.NewPCG(1, 2))
	falseRate := func(min int) float64 {
		rollbacks := 0
		for range 2000 {
			var w Window
			for range min {
				w.Add(r.Float64() < 0.01, time.Millisecond)
			}
			if v, _ := Judge(w, Rule{MinRequests: min, MaxErrorRate: 0.03}); v == Rollback {
				rollbacks++
			}
		}
		return float64(rollbacks) / 2000
	}
	small, large := falseRate(20), falseRate(1000)
	if small < 0.1 || large > 0.001 {
		t.Fatalf("false rollbacks: %.3f with 20 requests, %.3f with 1000", small, large)
	}
}
