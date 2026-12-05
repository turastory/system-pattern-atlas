package fanout

import (
	"context"
	"errors"
	"math"
	"sync/atomic"
	"testing"
	"time"
)

func backend(after time.Duration, value string, fails bool, cancelled *atomic.Int32) func(context.Context) (string, error) {
	return func(ctx context.Context) (string, error) {
		select {
		case <-time.After(after):
			if fails {
				return "", errors.New(value)
			}
			return value, nil
		case <-ctx.Done():
			cancelled.Add(1)
			return "", ctx.Err()
		}
	}
}

func TestSlowShareMatchesThePaper(t *testing.T) {
	if got := SlowShare(0.01, 100); math.Abs(got-0.634) > 0.001 {
		t.Fatalf("SlowShare(0.01, 100) = %.4f, want about 0.634", got)
	}
	if got := SlowShare(0.0001, 2000); math.Abs(got-0.181) > 0.001 {
		t.Fatalf("SlowShare(0.0001, 2000) = %.4f, want about 0.181", got)
	}
	if got := FanOutReaching(0.01, 0.5); got != 69 {
		t.Fatalf("FanOutReaching(0.01, 0.5) = %d, want 69", got)
	}
}

func TestFinishTime(t *testing.T) {
	latencies := []float64{12, 9, 100, 11, 10}
	if got := FinishTime(latencies, len(latencies)); got != 100 {
		t.Fatalf("all: %v", got)
	}
	if got := FinishTime(latencies, 4); got != 12 {
		t.Fatalf("4 of 5: %v", got)
	}
}

func TestCallAnswersWithEnoughAndCancelsTheRest(t *testing.T) {
	var cancelled atomic.Int32
	calls := []func(context.Context) (string, error){
		backend(5*time.Millisecond, "a", false, &cancelled),
		backend(8*time.Millisecond, "b", false, &cancelled),
		backend(2*time.Second, "c", false, &cancelled),
	}
	start := time.Now()
	result := Call(context.Background(), calls, 2)
	if took := time.Since(start); took > time.Second {
		t.Fatalf("waited %v for the slow call", took)
	}
	if result.Answered != 2 || !result.OK[0] || !result.OK[1] || result.OK[2] {
		t.Fatalf("result %+v", result)
	}
	deadline := time.Now().Add(time.Second)
	for cancelled.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if cancelled.Load() != 1 {
		t.Fatalf("slow call not cancelled")
	}
}

func TestCallStopsAtTheDeadline(t *testing.T) {
	var cancelled atomic.Int32
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Millisecond)
	defer cancel()
	calls := []func(context.Context) (string, error){
		backend(time.Millisecond, "a", false, &cancelled),
		backend(2*time.Second, "b", false, &cancelled),
	}
	result := Call(ctx, calls, len(calls))
	if !result.TimedOut || result.Answered != 1 || result.Values[0] != "a" {
		t.Fatalf("result %+v", result)
	}
}

func TestCallStopsWhenFailuresLeaveTooFew(t *testing.T) {
	var cancelled atomic.Int32
	calls := []func(context.Context) (string, error){
		backend(time.Millisecond, "a", true, &cancelled),
		backend(2*time.Millisecond, "b", true, &cancelled),
		backend(2*time.Second, "c", false, &cancelled),
	}
	start := time.Now()
	result := Call(context.Background(), calls, 2)
	if time.Since(start) > time.Second || result.Failed != 2 {
		t.Fatalf("result %+v", result)
	}
}
