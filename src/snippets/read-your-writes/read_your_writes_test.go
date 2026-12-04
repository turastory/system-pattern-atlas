package readyourwrites

import (
	"context"
	"errors"
	"testing"
	"time"
)

// replayedAfter fakes a replica that catches up after n checks.
func replayedAfter(n int, calls *int) CaughtUp {
	return func(_ context.Context, token string) (bool, error) {
		*calls++
		if token != "0/4035698" {
			return false, errors.New("unexpected token")
		}
		return *calls > n, nil
	}
}

func TestReadsOnTheReplicaWithoutAToken(t *testing.T) {
	calls := 0
	if got := Route(context.Background(), replayedAfter(0, &calls), Session{}, time.Second, time.Millisecond); got != Replica {
		t.Fatalf("got %v, want Replica", got)
	}
	if calls != 0 {
		t.Fatalf("checked the replica %d times without a token", calls)
	}
}

func TestWaitsForTheReplicaToReplayTheToken(t *testing.T) {
	calls := 0
	session := Session{Token: "0/4035698"}
	if got := Route(context.Background(), replayedAfter(3, &calls), session, time.Second, time.Millisecond); got != Replica {
		t.Fatalf("got %v, want Replica", got)
	}
	if calls != 4 {
		t.Fatalf("checked %d times, want 4", calls)
	}
}

func TestReadsOnThePrimaryAfterTheTimeout(t *testing.T) {
	calls := 0
	session := Session{Token: "0/4035698"}
	got := Route(context.Background(), replayedAfter(1000, &calls), session, 20*time.Millisecond, 5*time.Millisecond)
	if got != Primary {
		t.Fatalf("got %v, want Primary", got)
	}
	if calls < 2 || calls > 5 {
		t.Fatalf("checked %d times in 20ms at a 5ms poll", calls)
	}
}

func TestReadsOnThePrimaryWhenTheCheckFails(t *testing.T) {
	failing := func(context.Context, string) (bool, error) { return false, errors.New("connection refused") }
	if got := Route(context.Background(), failing, Session{Token: "0/1"}, time.Second, time.Millisecond); got != Primary {
		t.Fatalf("got %v, want Primary", got)
	}
}
