package jitter

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"
)

const ms = time.Millisecond

var policy = Policy{Wait: 100 * ms, Multiplier: 2, MaxWait: 2000 * ms, Factor: 0.5}

func waits(kind Kind, value float64, retries int) []time.Duration {
	b := &Backoff{Kind: kind, Policy: policy, Random: func() float64 { return value }}
	out := make([]time.Duration, retries)
	for i := range out {
		out[i] = b.Next()
	}
	return out
}

func TestKinds(t *testing.T) {
	cases := []struct {
		name  string
		kind  Kind
		value float64
		want  []time.Duration
	}{
		{"none waits the cap", None, 0.3, []time.Duration{100 * ms, 200 * ms, 400 * ms, 800 * ms, 1600 * ms, 2000 * ms}},
		{"full at its middle", Full, 0.5, []time.Duration{50 * ms, 100 * ms, 200 * ms, 400 * ms, 800 * ms, 1000 * ms}},
		{"equal keeps half", Equal, 0, []time.Duration{50 * ms, 100 * ms, 200 * ms, 400 * ms, 800 * ms, 1000 * ms}},
		{"decorrelated never below Wait", Decorrelated, 0, []time.Duration{100 * ms, 100 * ms, 100 * ms, 100 * ms, 100 * ms, 100 * ms}},
		{"randomized at its middle", Randomized, 0.5, []time.Duration{100 * ms, 200 * ms, 400 * ms, 800 * ms, 1600 * ms, 2000 * ms}},
	}
	for _, c := range cases {
		if got := waits(c.kind, c.value, 6); !slices.Equal(got, c.want) {
			t.Errorf("%s: got %v, want %v", c.name, got, c.want)
		}
	}
}

func TestDecorrelatedGrowsFromThePreviousWait(t *testing.T) {
	got := waits(Decorrelated, 0.999999, 4)
	for i, want := range []time.Duration{300 * ms, 900 * ms, 2000 * ms, 2000 * ms} {
		if got[i].Round(ms) != want {
			t.Fatalf("waits = %v, want about %v at %d", got, want, i)
		}
	}
}

func TestRandomizedLosesItsJitterPastTheCap(t *testing.T) {
	// Retry 7: 6,400 ms uncapped, spread 3,200 to 9,600 ms, all clamped to MaxWait.
	for _, value := range []float64{0, 0.25, 0.5, 0.99} {
		if got := waits(Randomized, value, 7)[6]; got != policy.MaxWait {
			t.Errorf("random %v: retry 7 waits %v, want exactly %v", value, got, policy.MaxWait)
		}
	}
}

func TestDoStopsAtMaxAttempts(t *testing.T) {
	fast := &Backoff{Kind: Full, Policy: Policy{Wait: ms, Multiplier: 2, MaxWait: 4 * ms}}
	unavailable := errors.New("503")
	calls := 0
	err := Do(context.Background(), fast, 4, func(error) bool { return true },
		func(context.Context) error { calls++; return unavailable })
	if !errors.Is(err, unavailable) || calls != 4 {
		t.Fatalf("err = %v, calls = %d", err, calls)
	}
}

func TestDoReturnsNonRetryableErrorsAtOnce(t *testing.T) {
	invalid := errors.New("400")
	calls := 0
	err := Do(context.Background(), &Backoff{Kind: Full, Policy: policy}, 4, func(error) bool { return false },
		func(context.Context) error { calls++; return invalid })
	if !errors.Is(err, invalid) || calls != 1 {
		t.Fatalf("err = %v, calls = %d", err, calls)
	}
}
