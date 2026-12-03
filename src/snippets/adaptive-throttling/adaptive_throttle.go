// Package adaptivethrottle is the client-side adaptive throttling of the Google SRE book,
// chapter 21 "Handling Overload".
//
// Each client counts, over a sliding window (two minutes in the book), requests (every attempt,
// including those it rejects itself) and accepts (requests the backend accepted). A new request
// is rejected locally, before it reaches the network, with probability
//
//	max(0, (requests - K*accepts) / (requests + 1))
//
// The window is a ring of buckets, so old counts fall out bucket by bucket. Time and the random
// number are passed in, so a test can replay a run.
package adaptivethrottle

import (
	"math"
	"sync"
	"time"
)

// RejectProbability is max(0, (requests - k*accepts) / (requests + 1)).
func RejectProbability(requests, accepts int, k float64) float64 {
	return math.Max(0, (float64(requests)-k*float64(accepts))/float64(requests+1))
}

type bucket struct {
	start             time.Time
	requests, accepts int
}

// Throttle is safe for concurrent use.
type Throttle struct {
	mu      sync.Mutex
	k       float64
	window  time.Duration
	width   time.Duration
	buckets []bucket
}

// New returns a throttle with multiplier k over window, counted in buckets of width.
// The book uses k = 2 and a window of two minutes.
func New(k float64, window, width time.Duration) *Throttle {
	return &Throttle{k: k, window: window, width: width, buckets: make([]bucket, int(window/width))}
}

func (t *Throttle) bucket(now time.Time) *bucket {
	n := now.UnixNano() / int64(t.width)
	b := &t.buckets[n%int64(len(t.buckets))]
	start := time.Unix(0, n*int64(t.width))
	if !b.start.Equal(start) {
		*b = bucket{start: start}
	}
	return b
}

func (t *Throttle) counts(now time.Time) (requests, accepts int) {
	oldest := now.Add(-t.window)
	for _, b := range t.buckets {
		if b.start.After(oldest) {
			requests += b.requests
			accepts += b.accepts
		}
	}
	return requests, accepts
}

// Probability is the chance that a request made now is rejected locally.
func (t *Throttle) Probability(now time.Time) float64 {
	t.mu.Lock()
	defer t.mu.Unlock()
	requests, accepts := t.counts(now)
	return RejectProbability(requests, accepts, t.k)
}

// Allow counts the attempt and reports whether to send it; random is in [0, 1).
func (t *Throttle) Allow(now time.Time, random float64) bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	requests, accepts := t.counts(now)
	p := RejectProbability(requests, accepts, t.k)
	t.bucket(now).requests++
	return random >= p
}

// Accepted records that the backend accepted a request.
func (t *Throttle) Accepted(now time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.bucket(now).accepts++
}
