// Package latency records request durations in a bucketed histogram that instances can merge,
// the way percentiles.ts does:
//   - Histogram counts each duration into fixed buckets, like a Prometheus classic histogram;
//   - Merge adds the counts of several instances, and Quantile estimates a percentile from the
//     merged counts with linear interpolation inside a bucket, like histogram_quantile;
//   - averaging each instance's percentile is not a percentile of all requests, so there is no
//     helper for it.
package latency

import (
	"errors"
	"math"
	"net/http"
	"slices"
	"sync"
	"time"
)

// DefaultBounds are Prometheus client_golang DefBuckets in seconds; +Inf is implicit.
var DefaultBounds = []float64{.005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10}

// Histogram counts observations per bucket. The zero value is not usable; call NewHistogram.
type Histogram struct {
	mu     sync.Mutex
	bounds []float64
	counts []uint64 // per bucket, not cumulative; the last is +Inf
}

// NewHistogram makes a histogram with the given upper bounds in increasing order.
func NewHistogram(bounds []float64) *Histogram {
	return &Histogram{bounds: slices.Clone(bounds), counts: make([]uint64, len(bounds)+1)}
}

// Observe counts one duration in seconds.
func (h *Histogram) Observe(seconds float64) {
	i, _ := slices.BinarySearch(h.bounds, seconds)
	h.mu.Lock()
	h.counts[i]++
	h.mu.Unlock()
}

// Count is the number of observations.
func (h *Histogram) Count() uint64 {
	h.mu.Lock()
	defer h.mu.Unlock()
	var total uint64
	for _, c := range h.counts {
		total += c
	}
	return total
}

// ErrBounds means the histograms have different bucket bounds and cannot be merged.
var ErrBounds = errors.New("latency: bucket bounds differ")

// Merge returns a histogram with the counts of all parts added together.
func Merge(parts ...*Histogram) (*Histogram, error) {
	if len(parts) == 0 {
		return nil, errors.New("latency: nothing to merge")
	}
	out := NewHistogram(parts[0].bounds)
	for _, p := range parts {
		if !slices.Equal(p.bounds, out.bounds) {
			return nil, ErrBounds
		}
		p.mu.Lock()
		for i, c := range p.counts {
			out.counts[i] += c
		}
		p.mu.Unlock()
	}
	return out, nil
}

// Quantile estimates the q-quantile (0 < q <= 1) in seconds: it finds the bucket the rank
// q*count falls in and interpolates linearly inside it, so the error is at most that bucket's
// width. A rank in the +Inf bucket returns the highest finite bound. NaN when empty.
func (h *Histogram) Quantile(q float64) float64 {
	h.mu.Lock()
	defer h.mu.Unlock()
	var total uint64
	for _, c := range h.counts {
		total += c
	}
	if total == 0 {
		return math.NaN()
	}
	rank := q * float64(total)
	lower, below := 0.0, 0.0
	for i, c := range h.counts {
		upto := below + float64(c)
		if upto >= rank {
			if i == len(h.bounds) {
				return lower
			}
			return lower + (h.bounds[i]-lower)*(rank-below)/float64(c)
		}
		if i < len(h.bounds) {
			lower = h.bounds[i]
		}
		below = upto
	}
	return lower
}

// Middleware observes how long next takes for every request.
func Middleware(h *Histogram, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		h.Observe(time.Since(start).Seconds())
	})
}

// Percentile is the nearest-rank percentile of raw samples: the smallest sample with at least
// q of all samples at or below it.
func Percentile(samples []float64, q float64) float64 {
	if len(samples) == 0 {
		return math.NaN()
	}
	sorted := slices.Clone(samples)
	slices.Sort(sorted)
	rank := int(math.Ceil(q*float64(len(sorted)))) - 1
	return sorted[max(0, min(rank, len(sorted)-1))]
}
