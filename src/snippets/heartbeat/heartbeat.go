// Package heartbeat holds two failure detectors for a peer that sends heartbeats: a fixed
// timeout, and the φ accrual failure detector of Hayashibara et al. (2004), which fits a normal
// distribution to recent inter-arrival times and outputs φ = -log10(P_later(now - last)).
// https://dspace.jaist.ac.jp/dspace/bitstream/10119/4784/1/IS-RR-2004-010.pdf
//
// Neither can tell a crashed peer from a paused or very slow one: both only see heartbeats stop.
package heartbeat

import (
	"errors"
	"math"
	"sync"
	"time"
)

// TimeoutDetector suspects the peer once no heartbeat arrived for Timeout.
type TimeoutDetector struct {
	Timeout time.Duration
	mu      sync.Mutex
	last    time.Time
}

// Heartbeat records a heartbeat that arrived at t.
func (d *TimeoutDetector) Heartbeat(t time.Time) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.last = t
}

// Available reports whether the peer is still trusted at now. True before the first heartbeat.
func (d *TimeoutDetector) Available(now time.Time) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.last.IsZero() || now.Sub(d.last) <= d.Timeout
}

// PhiDetector is a φ accrual failure detector.
type PhiDetector struct {
	// Threshold: suspect once φ reaches it. Akka and Cassandra default to 8.
	Threshold float64
	// WindowSize: how many recent inter-arrival times the distribution is fitted to.
	WindowSize int
	// MinStdDeviation keeps a very regular network from making the tolerance almost zero.
	MinStdDeviation time.Duration

	mu        sync.Mutex
	last      time.Time
	intervals []float64 // ms
}

// NewPhiDetector checks the options.
func NewPhiDetector(threshold float64, windowSize int, minStd time.Duration) (*PhiDetector, error) {
	if windowSize < 1 {
		return nil, errors.New("windowSize must be at least 1")
	}
	return &PhiDetector{Threshold: threshold, WindowSize: windowSize, MinStdDeviation: minStd}, nil
}

// Heartbeat records a heartbeat that arrived at t.
func (d *PhiDetector) Heartbeat(t time.Time) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if !d.last.IsZero() {
		d.intervals = append(d.intervals, float64(t.Sub(d.last))/float64(time.Millisecond))
		if len(d.intervals) > d.WindowSize {
			d.intervals = d.intervals[1:]
		}
	}
	d.last = t
}

// Phi is the suspicion level at now; 0 until two heartbeats gave one interval.
func (d *PhiDetector) Phi(now time.Time) float64 {
	d.mu.Lock()
	defer d.mu.Unlock()
	n := float64(len(d.intervals))
	if n == 0 {
		return 0
	}
	var sum float64
	for _, v := range d.intervals {
		sum += v
	}
	mean := sum / n
	var sq float64
	for _, v := range d.intervals {
		sq += (v - mean) * (v - mean)
	}
	std := math.Max(math.Sqrt(sq/n), float64(d.MinStdDeviation)/float64(time.Millisecond))
	elapsed := float64(now.Sub(d.last)) / float64(time.Millisecond)
	return PhiOf(elapsed, mean, std)
}

// Available reports whether φ is still below the threshold at now.
func (d *PhiDetector) Available(now time.Time) bool { return d.Phi(now) < d.Threshold }

// PhiOf is φ for elapsedMs since the last heartbeat under a normal distribution (mean, std in ms).
func PhiOf(elapsedMs, mean, std float64) float64 {
	later := 0.5 * math.Erfc((elapsedMs-mean)/(std*math.Sqrt2))
	return -math.Log10(math.Max(later, math.SmallestNonzeroFloat64))
}
