// Package concurrencylimit caps the requests in flight and moves the cap from what finished
// requests report, after Netflix concurrency-limits.
//
// Limiter admits a request while inflight < limit and rejects it at once otherwise. When the
// request finishes, its latency and the inflight count it saw on the way in go to the Algorithm.
//
// AIMD follows AIMDLimit (loss based): per finished request, a drop or a latency over Timeout
// multiplies the limit by BackoffRatio; otherwise it grows by 1 while at least half the limit is
// in flight. Gradient follows the formula of Netflix's "Performance Under Load" post with the
// probe of GradientLimit (latency based): once per Window,
//
//	gradient = clamp(RTTTolerance * minRTT / sampleRTT, 0.5, 1)
//	limit    = limit * gradient + queueSize,  queueSize = max(4, floor(sqrt(limit)))
//
// and every ProbeInterval windows it forgets minRTT and drops the limit to queueSize to measure
// again. Times are passed in, so a test can step the limiter.
package concurrencylimit

import (
	"math"
	"sync"
	"time"
)

// Sample is what a finished request reports.
type Sample struct {
	RTT      time.Duration
	Inflight int  // requests in flight when it went in, itself included
	Dropped  bool // timed out or the callee said it was overloaded
}

// Algorithm moves the limit. Limiter calls it with its own lock held.
type Algorithm interface {
	Limit() float64
	OnSample(s Sample, now time.Time)
}

// AIMD is a loss-based limit.
type AIMD struct {
	MinLimit, MaxLimit float64
	BackoffRatio       float64 // AIMDLimit default 0.9
	Timeout            time.Duration
	limit              float64
}

// NewAIMD starts at initial.
func NewAIMD(initial, minLimit, maxLimit, backoffRatio float64, timeout time.Duration) *AIMD {
	return &AIMD{MinLimit: minLimit, MaxLimit: maxLimit, BackoffRatio: backoffRatio, Timeout: timeout, limit: initial}
}

func (a *AIMD) Limit() float64 { return a.limit }

func (a *AIMD) OnSample(s Sample, _ time.Time) {
	next := a.limit
	if s.Dropped || s.RTT > a.Timeout {
		next = math.Floor(next * a.BackoffRatio)
	} else if float64(s.Inflight)*2 >= next {
		next++
	}
	a.limit = math.Min(a.MaxLimit, math.Max(a.MinLimit, next))
}

// QueueSize is GradientLimit's default allowance: the square root of the limit, at least 4.
func QueueSize(limit float64) float64 {
	return math.Max(4, math.Floor(math.Sqrt(limit)))
}

// Gradient is a latency-based limit, updated once per Window.
type Gradient struct {
	MinLimit, MaxLimit float64
	RTTTolerance       float64 // GradientLimit default 2.0
	Window             time.Duration
	ProbeInterval      int // windows between minRTT measurements; 0 never forgets minRTT

	limit       float64
	MinRTT      time.Duration // lowest window latency since the last probe; 0 until known
	windowEnd   time.Time
	sum         time.Duration
	count       int
	maxInflight int
	dropped     bool
	windows     int
}

// NewGradient starts at initial.
func NewGradient(initial, minLimit, maxLimit, rttTolerance float64, window time.Duration, probeInterval int) *Gradient {
	return &Gradient{MinLimit: minLimit, MaxLimit: maxLimit, RTTTolerance: rttTolerance, Window: window, ProbeInterval: probeInterval, limit: initial}
}

func (g *Gradient) Limit() float64 { return g.limit }

func (g *Gradient) OnSample(s Sample, now time.Time) {
	if g.windowEnd.IsZero() {
		g.windowEnd = now.Add(g.Window)
	}
	g.sum += s.RTT
	g.count++
	g.maxInflight = max(g.maxInflight, s.Inflight)
	g.dropped = g.dropped || s.Dropped
	if now.Before(g.windowEnd) {
		return
	}
	g.update(g.sum/time.Duration(g.count), g.maxInflight, g.dropped)
	g.windowEnd = now.Add(g.Window)
	g.sum, g.count, g.maxInflight, g.dropped = 0, 0, 0, false
}

func (g *Gradient) update(sample time.Duration, inflight int, dropped bool) {
	g.windows++
	if g.ProbeInterval > 0 && g.windows%g.ProbeInterval == 0 {
		g.MinRTT = 0
		g.limit = math.Max(g.MinLimit, QueueSize(g.limit))
		return
	}
	if g.MinRTT == 0 || sample < g.MinRTT {
		g.MinRTT = sample
	}
	if !dropped && float64(inflight) < g.limit/2 {
		return
	}
	next := g.limit * 0.9
	if !dropped {
		gradient := math.Max(0.5, math.Min(1, g.RTTTolerance*float64(g.MinRTT)/float64(sample)))
		next = g.limit*gradient + QueueSize(g.limit)
	}
	g.limit = math.Min(g.MaxLimit, math.Max(g.MinLimit, next))
}

// Limiter caps the requests in flight. It is safe for concurrent use.
type Limiter struct {
	mu        sync.Mutex
	algorithm Algorithm
	inflight  int
}

// New returns a limiter driven by algorithm.
func New(algorithm Algorithm) *Limiter { return &Limiter{algorithm: algorithm} }

// Ticket is proof of admission; pass it to Release.
type Ticket struct {
	start    time.Time
	inflight int
}

// Acquire admits the request (true) or rejects it at once (false, answer 429 or 503).
func (l *Limiter) Acquire(now time.Time) (Ticket, bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if float64(l.inflight) >= math.Floor(l.algorithm.Limit()) {
		return Ticket{}, false
	}
	l.inflight++
	return Ticket{start: now, inflight: l.inflight}, true
}

// Release reports a finished request; dropped when it timed out or the callee was overloaded.
func (l *Limiter) Release(t Ticket, now time.Time, dropped bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.inflight--
	l.algorithm.OnSample(Sample{RTT: now.Sub(t.start), Inflight: t.inflight, Dropped: dropped}, now)
}

// Limit is the number of requests admitted at once right now.
func (l *Limiter) Limit() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return int(l.algorithm.Limit())
}
