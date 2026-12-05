// Package activepassive is a failover monitor for an active-passive pair: probe the active
// server on a timer, declare it failed after FailureThreshold misses in a row, then promote the
// standby once (for PostgreSQL, SELECT pg_promote() on the standby).
//
// PostgreSQL does not detect a failed primary or notify the standby itself; a tool around it does.
// https://www.postgresql.org/docs/17/warm-standby-failover.html
package activepassive

import (
	"context"
	"errors"
	"time"
)

// Health of the active server as the detector sees it.
type Health int

const (
	Healthy Health = iota
	Suspect
	Failed
)

// Detector counts consecutive probe misses. Once failed it stays failed.
type Detector struct {
	Threshold int
	misses    int
	failed    bool
}

// Record adds one probe result and returns the health after it.
func (d *Detector) Record(ok bool) Health {
	if d.failed {
		return Failed
	}
	if ok {
		d.misses = 0
	} else {
		d.misses++
	}
	if d.misses >= d.Threshold {
		d.failed = true
		return Failed
	}
	if d.misses > 0 {
		return Suspect
	}
	return Healthy
}

// Monitor probes the active server and promotes the standby once it fails.
type Monitor struct {
	Interval         time.Duration
	FailureThreshold int
	// Probe returns nil when the active server answers, for example SELECT 1 with a timeout.
	Probe func(ctx context.Context) error
	// Promote makes the standby writable, for example SELECT pg_promote().
	Promote func(ctx context.Context) error
}

// ErrBadThreshold is returned when FailureThreshold is below 1.
var ErrBadThreshold = errors.New("activepassive: FailureThreshold must be at least 1")

// Run blocks until the active server fails and the standby is promoted, or ctx ends.
func (m *Monitor) Run(ctx context.Context) error {
	if m.FailureThreshold < 1 {
		return ErrBadThreshold
	}
	detector := &Detector{Threshold: m.FailureThreshold}
	ticker := time.NewTicker(m.Interval)
	defer ticker.Stop()
	for {
		if detector.Record(m.Probe(ctx) == nil) == Failed {
			return m.Promote(ctx)
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
		}
	}
}
