package backpressure

import (
	"context"
	"errors"
	"math"
	"testing"
	"time"
)

func TestPipeStopsReadingWhenTheConsumerFallsBehind(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	src := make(chan int)
	out := Pipe(ctx, src, 2)

	sent := 0
	for i := 0; i < 10; i++ {
		select {
		case src <- i:
			sent++
		case <-time.After(50 * time.Millisecond):
		}
	}
	// Two items wait in out, one is held by the copy loop's blocked send.
	if sent != 3 {
		t.Fatalf("sent %d items to a stalled consumer, want 3", sent)
	}
	if got := <-out; got != 0 {
		t.Fatalf("first item %d, want 0", got)
	}
}

func TestTryOfferDropsWhenFull(t *testing.T) {
	ch := make(chan int, 1)
	if !TryOffer(ch, 1) {
		t.Fatal("first offer refused")
	}
	if TryOffer(ch, 2) {
		t.Fatal("offer into a full channel accepted")
	}
}

func TestDemandAddsUpAndLimitsSends(t *testing.T) {
	d := NewDemand()
	if d.TryTake() {
		t.Fatal("sent without demand")
	}
	if err := d.Request(2); err != nil {
		t.Fatal(err)
	}
	if err := d.Request(1); err != nil {
		t.Fatal(err)
	}
	sent := 0
	for d.TryTake() {
		sent++
	}
	if sent != 3 {
		t.Fatalf("sent %d, want 3", sent)
	}
	if err := d.Request(0); !errors.Is(err, ErrNonPositiveRequest) {
		t.Fatalf("request(0) err = %v", err)
	}
}

func TestDemandUnbounded(t *testing.T) {
	d := NewDemand()
	_ = d.Request(math.MaxInt64)
	_ = d.Request(5)
	for i := 0; i < 1000; i++ {
		d.TryTake()
	}
	if d.Pending() != math.MaxInt64 {
		t.Fatalf("pending %d, want unbounded", d.Pending())
	}
}

func TestTakeWaitsForRequest(t *testing.T) {
	d := NewDemand()
	got := make(chan bool)
	go func() { got <- d.Take() }()
	select {
	case <-got:
		t.Fatal("Take returned without demand")
	case <-time.After(20 * time.Millisecond):
	}
	_ = d.Request(1)
	if !<-got {
		t.Fatal("Take returned false after a request")
	}
	go func() { got <- d.Take() }()
	d.Cancel()
	if <-got {
		t.Fatal("Take returned true after Cancel")
	}
}

func TestMaxThroughput(t *testing.T) {
	if got := MaxThroughput(8, 100); got != 80 {
		t.Fatalf("got %v, want 80", got)
	}
}
