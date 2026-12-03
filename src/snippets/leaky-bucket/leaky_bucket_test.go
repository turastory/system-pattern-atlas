package leakybucket

import (
	"context"
	"errors"
	"testing"
	"time"
)

var epoch = time.Unix(1_000, 0)

func at(ms int) time.Time { return epoch.Add(time.Duration(ms) * time.Millisecond) }

func TestGCRAAcceptsBurstPlusOneThenOnePerInterval(t *testing.T) {
	g := &GCRA{Rate: 5, Burst: 5}
	allowed := 0
	for range 10 {
		if ok, _ := g.Allow(at(0)); ok {
			allowed++
		}
	}
	if allowed != 6 {
		t.Fatalf("allowed %d at once, want 6 (burst + 1)", allowed)
	}
	if ok, wait := g.Allow(at(100)); ok || wait != 100*time.Millisecond {
		t.Fatalf("Allow at 100ms = %v, %v; want false, 100ms", ok, wait)
	}
	if ok, _ := g.Allow(at(200)); !ok {
		t.Fatal("one interval later a request should conform")
	}
}

func TestPacerSpacesAcceptedRequestsAndRejectsPastBurst(t *testing.T) {
	p := &Pacer{Rate: 5, Burst: 5}
	var times []time.Duration
	full := 0
	for range 10 {
		when, ok := p.reserve(at(0))
		if !ok {
			full++
			continue
		}
		times = append(times, when.Sub(at(0)))
	}
	want := []time.Duration{0, 200, 400, 600, 800, 1000}
	for i := range want {
		if times[i] != want[i]*time.Millisecond {
			t.Fatalf("send times %v, want %v ms", times, want)
		}
	}
	if full != 4 {
		t.Fatalf("rejected %d, want 4", full)
	}
}

func TestPacerTakeReturnsErrFull(t *testing.T) {
	p := &Pacer{Rate: 1, Burst: 1}
	ctx := context.Background()
	if err := p.Take(ctx); err != nil {
		t.Fatal(err)
	}
	p.next = time.Now().Add(time.Hour) // as if the queue were already long
	if err := p.Take(ctx); !errors.Is(err, ErrFull) {
		t.Fatalf("Take = %v, want ErrFull", err)
	}
}
