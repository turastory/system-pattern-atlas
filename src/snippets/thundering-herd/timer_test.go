package timer

import (
	"fmt"
	"math/rand/v2"
	"testing"
	"time"
)

func hostKeys(n int) []string {
	keys := make([]string, n)
	for i := range keys {
		keys[i] = fmt.Sprintf("host-%d/report-upload.timer", i)
	}
	return keys
}

func TestNoDelaySendsEveryHostInOneSecond(t *testing.T) {
	var delays []time.Duration
	for _, key := range hostKeys(1000) {
		delays = append(delays, Delay(Spread{}, key))
	}
	if got := PeakPerSecond(delays); got != 1000 {
		t.Fatalf("peak = %d, want 1000", got)
	}
}

func TestRandomizedDelaySpreadsHosts(t *testing.T) {
	spread := Spread{RandomizedDelay: 15 * time.Minute}
	for _, key := range hostKeys(1000) {
		d := Delay(spread, key)
		if d < 0 || d >= spread.RandomizedDelay {
			t.Fatalf("delay %v outside [0, %v)", d, spread.RandomizedDelay)
		}
	}
	// A fixed seed keeps the peak the same on every run.
	random := rand.New(rand.NewPCG(1, 2)).Float64
	var delays []time.Duration
	for range 1000 {
		delays = append(delays, RandomizedDelay(spread.RandomizedDelay, random))
	}
	// 1000 calls over 900 s average about 1.1 per second.
	if got := PeakPerSecond(delays); got > 8 {
		t.Fatalf("peak = %d, want at most 8", got)
	}
}

func TestFixedRandomDelayIsStablePerHost(t *testing.T) {
	spread := Spread{RandomizedDelay: 15 * time.Minute, FixedRandomDelay: true}
	seen := map[time.Duration]bool{}
	for _, key := range hostKeys(1000) {
		first, second := Delay(spread, key), Delay(spread, key)
		if first != second {
			t.Fatalf("%s: %v then %v", key, first, second)
		}
		seen[first] = true
	}
	if len(seen) < 990 {
		t.Fatalf("only %d distinct delays", len(seen))
	}
}
