package strategy

import (
	"errors"
	"slices"
	"testing"
	"time"
)

func delays(p Policy) []time.Duration {
	var out []time.Duration
	for _, attempt := range []int{1, 2, 3, 9} {
		out = append(out, p.Delay(attempt))
	}
	return out
}

func TestFromConfigBuildsTheNamedPolicy(t *testing.T) {
	ms := time.Millisecond
	cases := []struct {
		cfg  Config
		want []time.Duration
	}{
		{Config{Policy: "constant", Base: 100 * ms, Max: 100 * ms}, []time.Duration{100 * ms, 100 * ms, 100 * ms, 100 * ms}},
		{Config{Policy: "linear", Base: 100 * ms, Step: 50 * ms, Max: time.Second}, []time.Duration{100 * ms, 150 * ms, 200 * ms, 500 * ms}},
		{Config{Policy: "exponential", Base: 100 * ms, Factor: 2, Max: time.Second}, []time.Duration{100 * ms, 200 * ms, 400 * ms, time.Second}},
	}
	for _, c := range cases {
		p, err := FromConfig(c.cfg)
		if err != nil {
			t.Fatal(err)
		}
		if got := delays(p); !slices.Equal(got, c.want) {
			t.Fatalf("%s: %v, want %v", c.cfg.Policy, got, c.want)
		}
	}
}

func TestFromConfigRejectsUnknownNamesAndBadConfigs(t *testing.T) {
	for _, cfg := range []Config{
		{Policy: "fibonacci", Base: time.Millisecond, Max: time.Second},
		{Policy: "exponential", Base: time.Millisecond, Factor: 1, Max: time.Second},
		{Policy: "linear", Base: time.Second, Step: time.Millisecond, Max: time.Millisecond},
	} {
		if _, err := FromConfig(cfg); err == nil {
			t.Fatalf("%+v: want an error", cfg)
		}
	}
}

func TestRetryOnlyCallsThePolicy(t *testing.T) {
	var waits []time.Duration
	calls := 0
	err := Retry(PolicyFunc(func(attempt int) time.Duration { return time.Duration(attempt) * time.Second }), 4,
		func(d time.Duration) { waits = append(waits, d) },
		func() error {
			calls++
			if calls < 3 {
				return errors.New("busy")
			}
			return nil
		})
	if err != nil || calls != 3 || !slices.Equal(waits, []time.Duration{time.Second, 2 * time.Second}) {
		t.Fatalf("err=%v calls=%d waits=%v", err, calls, waits)
	}
}
