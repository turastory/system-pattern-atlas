// Package canaryrelease is the automated check of a canary release: look at what the canary
// answered since it started, and decide whether to keep waiting, keep the canary, or roll back.
//
// The check needs a minimum number of canary requests before it decides anything. Below that,
// a few unlucky errors look like a regression and a few lucky requests hide one. With a small
// canary share that minimum takes longer to reach, so a small canary is slower to judge.
//
// The recorded canary-release runs on this page ran this check in their controller every two
// seconds and rolled back on the first Rollback.
package canaryrelease

import (
	"fmt"
	"slices"
	"time"
)

// Window is what the canary answered since it started.
type Window struct {
	Requests  int
	Errors    int
	Latencies []time.Duration
}

// Add records one answer.
func (w *Window) Add(isError bool, latency time.Duration) {
	w.Requests++
	if isError {
		w.Errors++
	}
	w.Latencies = append(w.Latencies, latency)
}

// Rule is the threshold the canary must stay under. A zero MaxP99 skips the latency check.
type Rule struct {
	MinRequests  int
	MaxErrorRate float64
	MaxP99       time.Duration
}

// Verdict is what the controller does next.
type Verdict int

const (
	// Wait: too few canary requests to tell.
	Wait Verdict = iota
	// Keep: enough requests and every metric under its threshold.
	Keep
	// Rollback: a metric is over its threshold.
	Rollback
)

func (v Verdict) String() string {
	return [...]string{"wait", "keep", "rollback"}[v]
}

// Judge applies rule to the canary's window and says why.
func Judge(w Window, rule Rule) (Verdict, string) {
	if w.Requests < rule.MinRequests || w.Requests == 0 {
		return Wait, fmt.Sprintf("%d of %d requests", w.Requests, rule.MinRequests)
	}
	rate := float64(w.Errors) / float64(w.Requests)
	if rate > rule.MaxErrorRate {
		return Rollback, fmt.Sprintf("error rate %.2f%% > %.2f%%", rate*100, rule.MaxErrorRate*100)
	}
	if rule.MaxP99 > 0 {
		if p99 := Percentile(w.Latencies, 0.99); p99 > rule.MaxP99 {
			return Rollback, fmt.Sprintf("p99 %v > %v", p99, rule.MaxP99)
		}
	}
	return Keep, fmt.Sprintf("error rate %.2f%%", rate*100)
}

// Percentile is the nearest-rank percentile q (0 to 1) of latencies.
func Percentile(latencies []time.Duration, q float64) time.Duration {
	if len(latencies) == 0 {
		return 0
	}
	sorted := slices.Clone(latencies)
	slices.Sort(sorted)
	rank := int(q*float64(len(sorted))+0.999999) - 1
	return sorted[max(0, min(rank, len(sorted)-1))]
}
