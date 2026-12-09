// Package tightretry runs many clients against one server that fails for a while, once with
// clients that retry right away or after a fixed wait, and once with clients that back off
// exponentially with jitter. Time moves in 10 ms ticks on a virtual clock in one goroutine, and
// the only randomness is a seeded generator for jitter, so a seed gives the same run every time.
// Same model as retry.ts in this folder.
//
// The server serves CapacityPerTick attempts per tick from a FIFO queue of at most QueueLimit
// attempts and rejects the rest at once. A client stops waiting for an attempt after
// AttemptTimeoutMs; the server still serves that attempt later, and that work is wasted. During
// the outage the server rejects every attempt and its queue is empty.
//
// Backoff and jitter: Marc Brooker, "Timeouts, retries, and backoff with jitter", Amazon Builders'
// Library: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
package tightretry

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

// TickMs is the length of one step of the virtual clock.
const TickMs = 10

// Strategy names how a client waits before it sends a failed request again.
type Strategy string

const (
	// Immediate sends again on the next tick.
	Immediate Strategy = "immediate"
	// Fixed always waits BaseMs.
	Fixed Strategy = "fixed"
	// Exponential waits min(CapMs, BaseMs * 2^retry), the same for every client; no cap when
	// CapMs is 0.
	Exponential Strategy = "exponential"
	// FullJitter waits random(0, min(CapMs, BaseMs * 2^retry)).
	FullJitter Strategy = "full-jitter"
)

// Policy is the client's retry policy.
type Policy struct {
	Strategy Strategy
	BaseMs   float64
	CapMs    float64
	// Quota is a retry token bucket shared by all clients, with the AWS SDK standard-mode
	// numbers: it starts full at QuotaTokens, a retry costs RetryCost, a success after a retry
	// gives that cost back and a first-try success gives back 1. A request that would retry with
	// too few tokens fails at once. Zero QuotaTokens means no quota.
	QuotaTokens int
	RetryCost   int
}

// Config is the server, the load and the outage.
type Config struct {
	Seed             uint32
	DurationMs       int
	ArrivalsPerTick  int
	CapacityPerTick  int
	QueueLimit       int
	AttemptTimeoutMs int
	DeadlineMs       int
	OutageStartMs    int
	OutageEndMs      int
	WindowMs         int
}

// Window is what happened in one window of WindowMs.
type Window struct {
	StartMs   int
	Arrivals  int
	Attempts  int
	Successes int
	Wasted    int
	Rejected  int
	Pending   int
	Queue     int
}

// Report sums up a run.
type Report struct {
	Requests      int
	Succeeded     int
	GaveUp        int // past DeadlineMs
	Refused       int // no retry tokens left
	Attempts      int
	Wasted        int
	PeakPerSec    int
	RecoveredAtMs int // from then on the backlog stayed at its level before the outage; -1 never
	P99Ms         float64
	Windows       []Window
}

type request struct {
	startMs int
	retries int
	paid    int // tokens the last retry took
	nextMs  int // tick of the next attempt, -1 while an attempt is outstanding
	sentMs  int // when the outstanding attempt was sent
	attempt int // id of the outstanding attempt
	done    bool
}

type queued struct {
	req     *request
	attempt int
}

// Wait returns how long a client waits before retry number retry (1 for the first retry).
func Wait(p Policy, retry int, rng *Rng) float64 {
	switch p.Strategy {
	case Immediate:
		return 0
	case Fixed:
		return p.BaseMs
	}
	ceiling := p.BaseMs * math.Pow(2, float64(retry-1))
	if p.CapMs > 0 {
		ceiling = math.Min(p.CapMs, ceiling)
	}
	if p.Strategy == FullJitter {
		return rng.Next() * ceiling
	}
	return ceiling
}

// nextTick rounds a time up to the next tick after now.
func nextTick(nowMs int, waitMs float64) int {
	at := float64(nowMs) + math.Max(TickMs, waitMs)
	return int(math.Ceil(at/TickMs)) * TickMs
}

// Run plays the whole run and reports it.
func Run(c Config, p Policy) Report {
	rng := NewRng(c.Seed)
	var reqs []*request
	var queue []queued
	nextID := 0
	r := Report{RecoveredAtMs: -1}
	var latencies []float64
	w := Window{}
	prePending := 0
	tokens := p.QuotaTokens
	fail := func(q *request, now int) {
		if p.QuotaTokens > 0 {
			if tokens < p.RetryCost {
				q.done = true
				r.Refused++
				return
			}
			tokens -= p.RetryCost
			q.paid = p.RetryCost
		}
		q.retries++
		q.nextMs = nextTick(now, Wait(p, q.retries, rng))
	}
	for now := 0; now < c.DurationMs; now += TickMs {
		if now%c.WindowMs == 0 {
			w = Window{StartMs: now}
		}
		down := now >= c.OutageStartMs && now < c.OutageEndMs
		if down {
			queue = queue[:0]
		}
		// New requests, then attempts that are due, in order of arrival.
		for i := 0; i < c.ArrivalsPerTick; i++ {
			reqs = append(reqs, &request{startMs: now, nextMs: now})
			r.Requests++
			w.Arrivals++
		}
		live := reqs[:0]
		for _, q := range reqs {
			if q.done {
				continue
			}
			if now-q.startMs >= c.DeadlineMs {
				q.done = true
				r.GaveUp++
				continue
			}
			live = append(live, q)
			if q.nextMs != now {
				continue
			}
			r.Attempts++
			w.Attempts++
			nextID++
			q.attempt, q.sentMs, q.nextMs = nextID, now, -1
			if down || len(queue) >= c.QueueLimit {
				w.Rejected++
				fail(q, now)
				continue
			}
			queue = append(queue, queued{q, nextID})
		}
		reqs = live
		// The server serves the head of its queue.
		served := 0
		for served < c.CapacityPerTick && len(queue) > 0 {
			head := queue[0]
			queue = queue[1:]
			served++
			q := head.req
			if q.done || q.nextMs != -1 || q.attempt != head.attempt {
				r.Wasted++
				w.Wasted++
				continue
			}
			q.done = true
			if p.QuotaTokens > 0 {
				tokens = min(p.QuotaTokens, tokens+max(q.paid, 1))
			}
			r.Succeeded++
			w.Successes++
			latencies = append(latencies, float64(now+TickMs-q.startMs))
		}
		// Clients stop waiting for attempts that took too long.
		pending := 0
		for _, q := range reqs {
			if !q.done && q.nextMs == -1 && now+TickMs-q.sentMs >= c.AttemptTimeoutMs {
				fail(q, now)
			}
			if !q.done {
				pending++
			}
		}
		if now < c.OutageStartMs && pending > prePending {
			prePending = pending
		}
		if now >= c.OutageEndMs-TickMs {
			if pending > prePending {
				r.RecoveredAtMs = -1
			} else if r.RecoveredAtMs < 0 {
				r.RecoveredAtMs = now + TickMs
			}
		}
		if (now+TickMs)%c.WindowMs == 0 {
			w.Pending, w.Queue = pending, len(queue)
			r.Windows = append(r.Windows, w)
			if perSec := w.Attempts * 1000 / c.WindowMs; perSec > r.PeakPerSec {
				r.PeakPerSec = perSec
			}
		}
	}
	r.P99Ms = percentile(latencies, 0.99)
	return r
}

// percentile is the nearest-rank percentile of xs.
func percentile(xs []float64, p float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	s := append([]float64(nil), xs...)
	sort.Float64s(s)
	i := int(math.Ceil(p*float64(len(s)))) - 1
	return s[max(i, 0)]
}

// Base is the load of the recorded runs: 300 requests a second against a server that serves 1,000
// a second, a one-second outage from 1 s, 10 s in all.
var Base = Config{
	Seed: 1, DurationMs: 10_000, ArrivalsPerTick: 3, CapacityPerTick: 10, QueueLimit: 200,
	AttemptTimeoutMs: 100, DeadlineMs: 5_000, OutageStartMs: 1_000, OutageEndMs: 2_000, WindowMs: 100,
}

// The client policies of the recorded runs.
var (
	RetryNow    = Policy{Strategy: Immediate}
	RetryFixed  = Policy{Strategy: Fixed, BaseMs: 100}
	RetryJitter = Policy{Strategy: FullJitter, BaseMs: 20, CapMs: 1_000}
	// RetryQuota adds the AWS SDK standard-mode retry quota to RetryJitter.
	RetryQuota = Policy{Strategy: FullJitter, BaseMs: 20, CapMs: 1_000, QuotaTokens: 500, RetryCost: 14}
)
