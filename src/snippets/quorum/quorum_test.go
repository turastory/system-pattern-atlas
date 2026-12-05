package quorum

import (
	"context"
	"errors"
	"testing"
	"time"
)

type fake struct {
	delay time.Duration
	err   error
}

func (f fake) Write(ctx context.Context, _, _ string) error {
	select {
	case <-time.After(f.delay):
		return f.err
	case <-ctx.Done():
		return ctx.Err()
	}
}

var down = errors.New("down")

func TestMajority(t *testing.T) {
	for n, want := range map[int]int{3: 2, 4: 3, 5: 3} {
		if got := Majority(n); got != want {
			t.Fatalf("Majority(%d) = %d", n, got)
		}
	}
}

func TestReturnsAtWAcks(t *testing.T) {
	replicas := []Replica{fake{}, fake{delay: time.Millisecond}, fake{delay: time.Hour}}
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := Write(ctx, replicas, 2, "k", "v"); err != nil {
		t.Fatal(err)
	}
}

func TestFailsOnceQuorumIsOutOfReach(t *testing.T) {
	// Two of three replicas down: QUORUM (2) cannot be reached, ONE can.
	replicas := []Replica{fake{}, fake{err: down}, fake{err: down}}
	if err := Write(context.Background(), replicas, 2, "k", "v"); !errors.Is(err, ErrQuorum) || !errors.Is(err, down) {
		t.Fatalf("w=2: %v", err)
	}
	if err := Write(context.Background(), replicas, 1, "k", "v"); err != nil {
		t.Fatalf("w=1: %v", err)
	}
	if err := Write(context.Background(), replicas, 4, "k", "v"); err == nil {
		t.Fatal("w=4 accepted with 3 replicas")
	}
}
