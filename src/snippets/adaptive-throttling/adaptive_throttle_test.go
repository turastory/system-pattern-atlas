package adaptivethrottle

import (
	"math"
	"testing"
	"time"
)

var epoch = time.Unix(0, 0)

func at(ms int) time.Time { return epoch.Add(time.Duration(ms) * time.Millisecond) }

func TestRejectProbability(t *testing.T) {
	cases := []struct {
		requests, accepts int
		k, want           float64
	}{
		{100, 100, 2, 0},
		{200, 100, 2, 0},
		{300, 100, 2, 100.0 / 301},
		{300, 100, 1.1, 190.0 / 301},
	}
	for _, c := range cases {
		if got := RejectProbability(c.requests, c.accepts, c.k); math.Abs(got-c.want) > 1e-9 {
			t.Errorf("RejectProbability(%d, %d, %v) = %v, want %v", c.requests, c.accepts, c.k, got, c.want)
		}
	}
}

func TestThrottleCountsAttemptsAndAccepts(t *testing.T) {
	th := New(2, 10*time.Second, time.Second)
	for i := 0; i < 30; i++ {
		th.Allow(at(0), 0.99)
		if i < 10 {
			th.Accepted(at(0))
		}
	}
	if p := th.Probability(at(0)); math.Abs(p-10.0/31) > 1e-9 {
		t.Fatalf("probability = %v, want 10/31", p)
	}
	if th.Allow(at(0), 0.1) {
		t.Fatal("a roll under the probability should be rejected")
	}
	if !th.Allow(at(0), 0.9) {
		t.Fatal("a roll over the probability should be sent")
	}
}

func TestThrottleForgetsOldBuckets(t *testing.T) {
	th := New(2, 3*time.Second, time.Second)
	for i := 0; i < 10; i++ {
		th.Allow(at(500), 0.99)
	}
	if p := th.Probability(at(2900)); p == 0 {
		t.Fatal("10 requests with no accepts inside the window should give a probability")
	}
	if p := th.Probability(at(3000)); p != 0 {
		t.Fatalf("probability after the window = %v, want 0", p)
	}
}
