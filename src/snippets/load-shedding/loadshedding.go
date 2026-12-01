// Package loadshedding rejects requests early when a server is past its capacity, with the
// rules of Envoy's adaptive_concurrency filter (gradient controller, v1.36.4):
//
//   - A request goes through while in-flight < limit; otherwise it gets 503 at once.
//   - Every ConcurrencyUpdateInterval, the latencies of that window are aggregated at
//     SampleAggregatePercentile into sampleRTT, and
//     gradient = clamp((minRTT + minRTT*Buffer) / sampleRTT, 0.5, 2.0),
//     limit = floor(limit*gradient + sqrt(limit*gradient)), within [MinConcurrency, MaxConcurrencyLimit].
//   - minRTT is measured at start and every MinRTTInterval (plus up to Jitter): the limit is
//     pinned to MinConcurrency until RequestCount requests finish, then restored.
//
// Envoy aggregates with an approximate histogram; this code uses exact nearest-rank percentiles.
package loadshedding

import (
	"math"
	"math/rand/v2"
	"net/http"
	"slices"
	"sync"
	"time"
)

type Config struct {
	ConcurrencyUpdateInterval time.Duration // concurrency_update_interval (required)
	MaxConcurrencyLimit       int           // max_concurrency_limit (default 1000)
	SampleAggregatePercentile float64       // sample_aggregate_percentile, 0-100 (default 50)
	MinRTTInterval            time.Duration // min_rtt_calc_params.interval
	RequestCount              int           // request_count (default 50)
	Jitter                    float64       // jitter, percent of interval (default 15)
	MinConcurrency            int           // min_concurrency (default 3)
	Buffer                    float64       // buffer, percent of minRTT (default 25)
}

type Controller struct {
	cfg Config
	now func() time.Time

	mu             sync.Mutex
	limit          int
	outstanding    int
	samples        []time.Duration
	minRTT         time.Duration
	inMinRTTWindow bool
	minRTTEpoch    time.Time
	deferredLimit  int
	nextMinRTT     time.Time
	nextUpdate     time.Time
	consecutiveMin int
}

// New starts a controller in its first minRTT window. now is time.Now outside tests.
func New(cfg Config, now func() time.Time) *Controller {
	c := &Controller{cfg: cfg, now: now, limit: cfg.MinConcurrency}
	start := now()
	c.nextUpdate = start.Add(cfg.ConcurrencyUpdateInterval)
	c.enterMinRTTWindow(start)
	return c
}

// Limit is the current concurrency limit (Envoy's concurrency_limit gauge).
func (c *Controller) Limit() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.advance(c.now())
	return c.limit
}

// MinRTT is the last measured minRTT (min_rtt_msecs).
func (c *Controller) MinRTT() time.Duration {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.minRTT
}

// Acquire admits a request. When it returns ok, call done when the response is sent;
// pass sample=false if the caller went away without a response.
func (c *Controller) Acquire() (done func(sample bool), ok bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	sentAt := c.now()
	c.advance(sentAt)
	if c.outstanding >= c.limit {
		return nil, false
	}
	c.outstanding++
	return func(sample bool) { c.release(sentAt, sample) }, true
}

func (c *Controller) release(sentAt time.Time, sample bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := c.now()
	c.advance(now)
	c.outstanding--
	// Envoy drops samples of requests sent before the latest minRTT window started.
	if !sample || sentAt.Before(c.minRTTEpoch) {
		return
	}
	c.samples = append(c.samples, now.Sub(sentAt))
	if c.inMinRTTWindow && len(c.samples) >= c.cfg.RequestCount {
		c.minRTT = percentile(c.samples, c.cfg.SampleAggregatePercentile)
		c.samples = c.samples[:0]
		c.setLimit(c.deferredLimit, now) // still inside the window, as in Envoy
		c.inMinRTTWindow = false
		c.nextMinRTT = now.Add(c.cfg.MinRTTInterval + jitter(c.cfg.MinRTTInterval, c.cfg.Jitter))
		c.nextUpdate = now.Add(c.cfg.ConcurrencyUpdateInterval)
	}
}

// advance runs the update windows that are due. The caller holds mu.
func (c *Controller) advance(now time.Time) {
	if !c.inMinRTTWindow && !c.nextMinRTT.IsZero() && !c.nextMinRTT.After(now) {
		c.enterMinRTTWindow(c.nextMinRTT)
	}
	for !c.nextUpdate.After(now) {
		at := c.nextUpdate
		c.nextUpdate = at.Add(c.cfg.ConcurrencyUpdateInterval)
		if c.inMinRTTWindow || len(c.samples) == 0 {
			continue
		}
		sampleRTT := percentile(c.samples, c.cfg.SampleAggregatePercentile)
		c.samples = c.samples[:0]
		c.setLimit(c.newLimit(sampleRTT), at)
		if !c.nextMinRTT.After(at) {
			c.enterMinRTTWindow(at)
		}
	}
}

func (c *Controller) newLimit(sampleRTT time.Duration) int {
	buffered := float64(c.minRTT) * (1 + c.cfg.Buffer/100)
	gradient := math.Max(0.5, math.Min(2.0, buffered/float64(sampleRTT)))
	limit := float64(c.limit) * gradient
	next := int(limit + math.Sqrt(limit))
	return max(c.cfg.MinConcurrency, min(c.cfg.MaxConcurrencyLimit, next))
}

func (c *Controller) enterMinRTTWindow(at time.Time) {
	if c.inMinRTTWindow {
		return
	}
	c.inMinRTTWindow = true
	c.minRTTEpoch = at
	c.deferredLimit = c.limit
	c.setLimit(c.cfg.MinConcurrency, at)
	c.samples = c.samples[:0]
}

func (c *Controller) setLimit(next int, at time.Time) {
	atMin := !c.inMinRTTWindow && c.limit == c.cfg.MinConcurrency && next == c.cfg.MinConcurrency
	if atMin {
		c.consecutiveMin++
	} else {
		c.consecutiveMin = 0
	}
	c.limit = next
	// Five windows in a row at the minimum suggest a bad minRTT: measure it again now.
	if c.consecutiveMin >= 5 {
		c.nextMinRTT = at
	}
}

func jitter(interval time.Duration, percent float64) time.Duration {
	span := int64(math.Ceil(float64(interval) * percent / 100))
	if span <= 0 {
		return 0
	}
	return time.Duration(rand.Int64N(span))
}

func percentile(samples []time.Duration, p float64) time.Duration {
	sorted := slices.Clone(samples)
	slices.Sort(sorted)
	rank := max(1, int(math.Ceil(p/100*float64(len(sorted)))))
	return sorted[rank-1]
}

// Middleware answers 503 when the server is over its concurrency limit, before the handler runs.
// Health checks should bypass it (Envoy skips them so they don't pull minRTT down).
func Middleware(c *Controller, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		done, ok := c.Acquire()
		if !ok {
			http.Error(w, "reached concurrency limit", http.StatusServiceUnavailable)
			return
		}
		// A canceled request (the client left) frees its slot without a latency sample.
		defer func() { done(r.Context().Err() == nil) }()
		next.ServeHTTP(w, r)
	})
}

// Stale reports whether a request waited in a queue longer than maxQueue; a worker that takes
// it off the queue should drop it instead of doing work nobody is waiting for.
func Stale(enqueuedAt, now time.Time, maxQueue time.Duration) bool {
	return now.Sub(enqueuedAt) > maxQueue
}
