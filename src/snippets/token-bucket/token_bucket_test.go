package tokenbucket

import (
	"context"
	"errors"
	"testing"
	"time"
)

var epoch = time.Unix(0, 0)

func at(ms int) time.Time { return epoch.Add(time.Duration(ms) * time.Millisecond) }

func TestAllowLetsBurstThroughThenRate(t *testing.T) {
	b := &Bucket{Rate: 5, Burst: 10}
	allowed := 0
	for range 15 {
		if ok, _ := b.Allow(at(0)); ok {
			allowed++
		}
	}
	if allowed != 10 {
		t.Fatalf("burst allowed %d, want 10", allowed)
	}
	if ok, wait := b.Allow(at(100)); ok || wait != 100*time.Millisecond {
		t.Fatalf("Allow at 100ms = %v, %v; want false, 100ms", ok, wait)
	}
	if ok, _ := b.Allow(at(200)); !ok {
		t.Fatal("a token should be back after 200ms at 5/s")
	}
}

func TestReserveSpacesWaitsAndRespectsMaxWait(t *testing.T) {
	b := &Bucket{Rate: 5, Burst: 2}
	var waits []time.Duration
	for range 4 {
		_, wait := b.Reserve(at(0), time.Second)
		waits = append(waits, wait)
	}
	want := []time.Duration{0, 0, 200 * time.Millisecond, 400 * time.Millisecond}
	for i := range want {
		if waits[i] != want[i] {
			t.Fatalf("waits = %v, want %v", waits, want)
		}
	}
	if ok, wait := b.Reserve(at(0), 500*time.Millisecond); ok || wait != 600*time.Millisecond {
		t.Fatalf("Reserve over maxWait = %v, %v; want false, 600ms", ok, wait)
	}
}

func TestWaitGivesUpBeforeADeadlineItCannotMeet(t *testing.T) {
	b := &Bucket{Rate: 1, Burst: 1}
	if err := b.Wait(context.Background()); err != nil {
		t.Fatalf("first Wait: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	start := time.Now()
	if err := b.Wait(ctx); !errors.Is(err, ErrWouldExceedDeadline) {
		t.Fatalf("Wait = %v, want ErrWouldExceedDeadline", err)
	}
	if time.Since(start) > 40*time.Millisecond {
		t.Fatal("Wait slept before giving up")
	}
}
