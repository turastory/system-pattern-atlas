// Package clockskew shows three places where a wall clock decides something, and the safer form
// of each. Same rules as clockSkew.ts in this folder.
//
//   - LWWMerge: a last-write-wins register keeps the larger stamp, so a writer whose clock is
//     behind loses its newer write.
//   - Lease: time.Now carries a monotonic reading and time.Since uses it, so the lease keeps
//     counting real elapsed time even when the wall clock is stepped. Strip it with Round(0)
//     (or build the start from Unix values) and the lease follows the wall clock again.
//   - CommitWait: take the latest possible time as the timestamp, then wait until the earliest
//     possible time has passed it, as Spanner does with TrueTime.
//
// https://pkg.go.dev/time#hdr-Monotonic_Clocks
package clockskew

import "time"

// Stamped is one write to a last-write-wins register.
type Stamped struct {
	Value   string
	StampMs int64 // the writer's clock when it wrote
	Writer  string
}

// LWWMerge returns the value the register keeps: the larger stamp, ties to the larger writer.
func LWWMerge(current *Stamped, incoming Stamped) Stamped {
	if current == nil {
		return incoming
	}
	if incoming.StampMs != current.StampMs {
		if incoming.StampMs > current.StampMs {
			return incoming
		}
		return *current
	}
	if incoming.Writer > current.Writer {
		return incoming
	}
	return *current
}

// Lease is a lease judged by how long ago it was requested.
type Lease struct {
	Duration time.Duration
	Margin   time.Duration // stop this much earlier, for rate error between clocks
	Since    func(time.Time) time.Duration
	started  time.Time
	held     bool
}

// NewLease returns a lease measured with time.Since, which reads the monotonic clock.
func NewLease(duration, margin time.Duration) *Lease {
	return &Lease{Duration: duration, Margin: margin, Since: time.Since}
}

// Requested starts the timer; call it just before sending the lease request.
func (l *Lease) Requested(now time.Time) {
	l.started, l.held = now, true
}

// IsHeld reports whether the lease is still safe to act on.
func (l *Lease) IsHeld() bool {
	return l.held && l.Since(l.started) < l.Duration-l.Margin
}

// Interval is a clock reading with its error bound: true time is between Earliest and Latest.
type Interval struct{ Earliest, Latest int64 }

// CommitWait picks a timestamp and sleeps until it has certainly passed.
func CommitWait(now func() Interval, sleep func(int64)) int64 {
	ts := now().Latest
	for r := now(); r.Earliest <= ts; r = now() {
		sleep(ts - r.Earliest + 1)
	}
	return ts
}
