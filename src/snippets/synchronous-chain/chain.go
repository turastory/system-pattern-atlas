// Package chain sends requests through k services that each answer with availability a and a
// seeded latency, in three shapes: a synchronous chain (each service calls the next and waits),
// a parallel fan-out (the entry service calls the other k-1 at once and waits for all), and
// asynchronous messaging (the entry service publishes to a broker and answers; consumers do the
// rest later and retry a failed step). Every hop draws three numbers from one mulberry32
// generator, so a seed gives the same run every time. Same model as chain.ts in this folder.
//
// Synchronous chains as an antipattern: Microsoft, .NET Microservices Architecture,
// "Communication in a microservice architecture":
// https://learn.microsoft.com/en-us/dotnet/architecture/microservices/architect-microservice-container-applications/communication-in-microservice-architecture
package chain

import (
	"math"
	"sort"
)

// Rng is mulberry32, a small seeded generator (the same as the site's TypeScript model).
type Rng struct{ state uint32 }

// NewRng seeds a generator.
func NewRng(seed uint32) *Rng { return &Rng{state: seed} }

// Next returns a number in [0, 1).
func (r *Rng) Next() float64 {
	r.state += 0x6d2b79f5
	t := r.state
	t = (t ^ (t >> 15)) * (t | 1)
	t ^= t + (t^(t>>7))*(t|61)
	return float64(t^(t>>14)) / 4294967296
}

// Service is how every service in the model answers one call.
type Service struct {
	Availability float64 // share of calls that succeed
	BaseMs       float64 // own work per call
	JitterMs     float64 // extra latency, uniform in [0, JitterMs)
	SlowRate     float64 // share of calls that are slow
	SlowMs       float64 // extra latency of a slow call
}

// Hop is one call to one service.
type Hop struct {
	OK bool
	Ms float64
}

// Call draws one hop: success, then jitter, then whether it is slow.
func (s Service) Call(rng *Rng) Hop {
	ok := rng.Next() < s.Availability
	ms := s.BaseMs + float64(rng.Next()*s.JitterMs) // float64() keeps arm64 from fusing this into one FMA
	if rng.Next() < s.SlowRate {
		ms += s.SlowMs
	}
	return Hop{ok, ms}
}

// Shape is how the k services take part in one request.
type Shape string

const (
	Chain  Shape = "chain"  // service 1 calls 2, 2 calls 3, ... and each waits
	Fanout Shape = "fanout" // service 1 calls 2..k at once and waits for all
	Async  Shape = "async"  // service 1 publishes to a broker and answers; 2..k consume later
)

// Result is one request as the client sees it. For Async, LagMs is how long after the answer
// the last consumer finished, retries included, and Retries counts consumer steps tried again.
type Result struct {
	OK      bool
	Ms      float64
	LagMs   float64
	Retries int
}

// Request sends one request through k services in `shape`. A failed consumer step in Async is
// tried again after retryDelayMs until it succeeds.
func Request(s Service, rng *Rng, shape Shape, k int, retryDelayMs float64) Result {
	switch shape {
	case Fanout:
		entry := s.Call(rng)
		ok, slowest := entry.OK, 0.0
		for range k - 1 {
			h := s.Call(rng)
			ok = ok && h.OK
			slowest = max(slowest, h.Ms)
		}
		return Result{OK: ok, Ms: entry.Ms + slowest}
	case Async:
		entry := s.Call(rng)
		broker := s.Call(rng)
		r := Result{OK: entry.OK && broker.OK, Ms: entry.Ms + broker.Ms}
		if !r.OK {
			return r
		}
		for range k - 1 {
			for {
				h := s.Call(rng)
				r.LagMs += h.Ms
				if h.OK {
					break
				}
				r.LagMs += retryDelayMs
				r.Retries++
			}
		}
		return r
	default:
		r := Result{OK: true}
		for range k {
			h := s.Call(rng)
			if r.OK {
				r.Ms += h.Ms // a failed hop answers at once; later hops never run
				r.OK = h.OK
			}
		}
		return r
	}
}

// Report sums up a run.
type Report struct {
	Requests, OK       int
	P50Ms, P99Ms       float64 // of successful requests
	LagP50Ms, LagP99Ms float64 // Async only
	Retried            int     // Async only: answered requests whose consumers retried a step
	MaxLagMs           float64 // Async only
}

// Run sends `requests` requests one after another from one generator.
func Run(s Service, seed uint32, shape Shape, k, requests int, retryDelayMs float64) Report {
	rng := NewRng(seed)
	r := Report{Requests: requests}
	var ms, lag []float64
	for range requests {
		res := Request(s, rng, shape, k, retryDelayMs)
		if !res.OK {
			continue
		}
		r.OK++
		ms = append(ms, res.Ms)
		lag = append(lag, res.LagMs)
		if res.Retries > 0 {
			r.Retried++
		}
	}
	r.P50Ms, r.P99Ms = Percentile(ms, 0.50), Percentile(ms, 0.99)
	if shape == Async {
		r.LagP50Ms, r.LagP99Ms = Percentile(lag, 0.50), Percentile(lag, 0.99)
		r.MaxLagMs = Percentile(lag, 1)
	}
	return r
}

// Percentile is the nearest-rank percentile of `values` (0 for none).
func Percentile(values []float64, p float64) float64 {
	if len(values) == 0 {
		return 0
	}
	sorted := append([]float64(nil), values...)
	sort.Float64s(sorted)
	rank := int(math.Ceil(p*float64(len(sorted)))) - 1
	return sorted[max(0, min(rank, len(sorted)-1))]
}
