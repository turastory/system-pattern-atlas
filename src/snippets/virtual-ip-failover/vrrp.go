// Package vrrp has the VRRPv3 timers of RFC 9568 and a Backup router's down timer.
//
// A Backup declares the Active router down after
// Active_Down_Interval = 3 * Active_Adver_Interval + Skew_Time, with
// Skew_Time = (256 - Priority) * Active_Adver_Interval / 256. An advertisement with priority 0
// (the Active router is stopping) shortens the wait to Skew_Time. A Backup with Preempt_Mode on
// discards advertisements with a lower priority than its own, so it takes over from them.
// https://www.rfc-editor.org/rfc/rfc9568.html (sections 6.1 and 6.4.2)
package vrrp

import "time"

// SkewTime is Skew_Time for priority 1 to 254 and the advertisement interval.
func SkewTime(priority int, interval time.Duration) time.Duration {
	return time.Duration(256-priority) * interval / 256
}

// ActiveDownInterval is how long a Backup waits without advertisements before taking over.
func ActiveDownInterval(priority int, interval time.Duration) time.Duration {
	return 3*interval + SkewTime(priority, interval)
}

// Backup is the down timer of a Backup router.
type Backup struct {
	Priority int
	Preempt  bool
	deadline time.Time
}

// Advert handles one advertisement that arrived at now.
func (b *Backup) Advert(now time.Time, priority int, interval time.Duration) {
	switch {
	case priority == 0:
		b.deadline = now.Add(SkewTime(b.Priority, interval))
	case !b.Preempt || priority >= b.Priority:
		b.deadline = now.Add(ActiveDownInterval(b.Priority, interval))
	default:
		// Discarded: the timer keeps running, so the higher priority Backup takes over.
	}
}

// Start arms the timer as if an advertisement had just arrived.
func (b *Backup) Start(now time.Time, interval time.Duration) {
	b.deadline = now.Add(ActiveDownInterval(b.Priority, interval))
}

// Expired reports whether the Active router counts as down at now.
func (b *Backup) Expired(now time.Time) bool { return !b.deadline.IsZero() && !now.Before(b.deadline) }
