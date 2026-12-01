// Package timer spreads hosts that run the same scheduled job, in the shape of systemd timers.
//
// Every host has a timer with the same OnCalendar= (say, hourly). Without a delay, all of them
// call the shared service in the same second. RandomizedDelaySec= adds an evenly distributed
// delay between 0 and the given value; FixedRandomDelay=true keeps that delay the same on every
// run of the host's timer.
package timer

import (
	"hash/fnv"
	"math/rand/v2"
	"time"
)

// Spread holds the two systemd settings.
type Spread struct {
	RandomizedDelay  time.Duration // RandomizedDelaySec=
	FixedRandomDelay bool          // FixedRandomDelay=
}

// RandomizedDelay returns a new delay in [0, max) for one run.
func RandomizedDelay(max time.Duration, random func() float64) time.Duration {
	return time.Duration(random() * float64(max))
}

// FixedRandomDelay returns a delay that stays the same for one host and unit across runs.
// systemd hashes the machine ID, the manager's user and the unit name with SipHash-2-4
// (src/core/timer.c) and takes the hash modulo the delay. This hashes one host key with 32-bit
// FNV-1a and scales it into the window, so it gives different delays than systemd would.
func FixedRandomDelay(max time.Duration, hostKey string) time.Duration {
	h := fnv.New32a()
	h.Write([]byte(hostKey))
	return time.Duration(float64(h.Sum32()) / (1 << 32) * float64(max))
}

// Delay is how long one host waits after the calendar time on this run.
func Delay(s Spread, hostKey string) time.Duration {
	if s.RandomizedDelay <= 0 {
		return 0
	}
	if s.FixedRandomDelay {
		return FixedRandomDelay(s.RandomizedDelay, hostKey)
	}
	return RandomizedDelay(s.RandomizedDelay, rand.Float64)
}

// PeakPerSecond is the highest number of calls that land in one second.
func PeakPerSecond(delays []time.Duration) int {
	perSecond := map[int64]int{}
	peak := 0
	for _, d := range delays {
		second := int64(d / time.Second)
		perSecond[second]++
		peak = max(peak, perSecond[second])
	}
	return peak
}
