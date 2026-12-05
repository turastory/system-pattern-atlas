// Package fanout calls many backends in parallel, the way fanout.ts does:
//   - a request that waits for every call is as slow as the slowest; with each call slow with
//     probability p, independently, it meets a slow call with probability 1-(1-p)^n;
//   - Call can answer once Need calls are back (a "good enough" answer) or when the context's
//     deadline passes, and cancels the calls still running.
package fanout

import (
	"context"
	"math"
	"slices"
)

// SlowShare is the share of fan-out requests that meet at least one slow call.
func SlowShare(p float64, n int) float64 {
	return 1 - math.Pow(1-p, float64(n))
}

// FanOutReaching is the smallest fan-out at which at least share of requests meet a slow call.
func FanOutReaching(p, share float64) int {
	return int(math.Ceil(math.Log(1-share) / math.Log(1-p)))
}

// FinishTime is when a request that waits for need of its calls finishes: the need-th fastest.
func FinishTime(latencies []float64, need int) float64 {
	sorted := slices.Clone(latencies)
	slices.Sort(sorted)
	need = max(1, min(need, len(sorted)))
	return sorted[need-1]
}

// Result holds one slot per call in call order; OK[i] is false when call i did not answer.
type Result[T any] struct {
	Values   []T
	OK       []bool
	Answered int
	Failed   int
	TimedOut bool
}

type answer[T any] struct {
	index int
	value T
	err   error
}

// Call runs every call at once and returns when need have answered, when ctx is done, or when
// too many have failed to reach need. Calls still running see their context cancelled.
func Call[T any](ctx context.Context, calls []func(context.Context) (T, error), need int) Result[T] {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	result := Result[T]{Values: make([]T, len(calls)), OK: make([]bool, len(calls))}
	if len(calls) == 0 || need <= 0 {
		return result
	}
	answers := make(chan answer[T], len(calls))
	for i, call := range calls {
		go func() {
			value, err := call(ctx)
			answers <- answer[T]{index: i, value: value, err: err}
		}()
	}
	for result.Answered < need && len(calls)-result.Failed >= need {
		select {
		case <-ctx.Done():
			result.TimedOut = true
			return result
		case got := <-answers:
			if got.err != nil {
				result.Failed++
				continue
			}
			result.Values[got.index] = got.value
			result.OK[got.index] = true
			result.Answered++
		}
	}
	return result
}
