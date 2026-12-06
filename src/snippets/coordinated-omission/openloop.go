// Package openloop is a constant-rate load generator that avoids coordinated omission, the way
// omission.ts models it:
//   - Run sends request i at start + i/rate on its own goroutine, whatever earlier responses
//     do, so a pause in the service cannot slow the schedule down;
//   - each Sample keeps the intended send time, the actual send and the answer, and Latency
//     measures from the intended time (as wrk2 does), so time spent waiting to be sent counts;
//   - Correct repairs samples from a closed loop afterwards with HdrHistogram's
//     recordValueWithExpectedInterval rule.
package openloop

import (
	"context"
	"sync"
	"time"
)

// Sample is one request: when it was due, when it went out, when it was answered.
type Sample struct {
	Intended time.Time
	Sent     time.Time
	Done     time.Time
	Err      error
}

// Latency is measured from the intended send time.
func (s Sample) Latency() time.Duration { return s.Done.Sub(s.Intended) }

// ServiceTime is measured from the actual send; it hides time spent waiting to be sent.
func (s Sample) ServiceTime() time.Duration { return s.Done.Sub(s.Sent) }

// Run offers rate requests per second for d and returns one Sample per scheduled request, in
// schedule order. send must be safe to call concurrently. A request that is due after ctx ends
// is not sent.
func Run(ctx context.Context, rate int, d time.Duration, send func(context.Context) error) []Sample {
	interval := time.Second / time.Duration(rate)
	samples := make([]Sample, int(d/interval))
	var wg sync.WaitGroup
	start := time.Now()
	sent := 0
	for i := range samples {
		due := start.Add(time.Duration(i) * interval)
		timer := time.NewTimer(time.Until(due))
		select {
		case <-ctx.Done():
			timer.Stop()
		case <-timer.C:
		}
		if ctx.Err() != nil {
			break
		}
		sent++
		wg.Add(1)
		go func(i int, due time.Time) {
			defer wg.Done()
			at := time.Now()
			err := send(ctx)
			samples[i] = Sample{Intended: due, Sent: at, Done: time.Now(), Err: err}
		}(i, due)
	}
	wg.Wait()
	return samples[:sent]
}

// Correct adds, for each value above expected, the values a closed loop that kept its pace would
// have recorded: value-expected, value-2*expected, ... while at least expected.
func Correct(values []time.Duration, expected time.Duration) []time.Duration {
	out := append([]time.Duration(nil), values...)
	for _, v := range values {
		for missing := v - expected; missing >= expected; missing -= expected {
			out = append(out, missing)
		}
	}
	return out
}
