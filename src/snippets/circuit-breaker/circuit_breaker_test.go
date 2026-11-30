package circuitbreaker

import (
	"errors"
	"testing"
	"time"
)

var errDown = errors.New("down")

func setup() (*Breaker, *time.Time) {
	clock := time.Unix(0, 0)
	b := New(Config{
		FailureRateThreshold:                  50,
		SlidingWindowSize:                     4,
		MinimumNumberOfCalls:                  4,
		WaitDurationInOpenState:               time.Second,
		PermittedNumberOfCallsInHalfOpenState: 2,
	}, func() time.Time { return clock })
	return b, &clock
}

func call(b *Breaker, fail bool) error {
	return b.Do(func() error {
		if fail {
			return errDown
		}
		return nil
	})
}

func TestOpensAtThreshold(t *testing.T) {
	b, _ := setup()
	call(b, false)
	call(b, false)
	call(b, true)
	if b.State() != Closed {
		t.Fatalf("state = %s, want CLOSED before the threshold", b.State())
	}
	call(b, true)
	if b.State() != Open {
		t.Fatalf("state = %s, want OPEN at 50%%", b.State())
	}
}

func TestRejectsWhileOpenThenTrialsAfterWait(t *testing.T) {
	b, clock := setup()
	for range 4 {
		call(b, true)
	}
	if err := call(b, false); !errors.Is(err, ErrNotPermitted) {
		t.Fatalf("err = %v, want ErrNotPermitted while OPEN", err)
	}
	*clock = clock.Add(time.Second)
	if err := call(b, false); err != nil {
		t.Fatalf("trial call err = %v", err)
	}
	if b.State() != HalfOpen {
		t.Fatalf("state = %s, want HALF_OPEN after one trial", b.State())
	}
	call(b, false)
	if b.State() != Closed {
		t.Fatalf("state = %s, want CLOSED after successful trials", b.State())
	}
}

func TestFailedTrialsOpenAgain(t *testing.T) {
	b, clock := setup()
	for range 4 {
		call(b, true)
	}
	*clock = clock.Add(time.Second)
	call(b, true)
	call(b, true)
	if b.State() != Open {
		t.Fatalf("state = %s, want OPEN after failed trials", b.State())
	}
}
