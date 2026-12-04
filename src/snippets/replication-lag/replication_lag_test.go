package replicationlag

import (
	"database/sql"
	"testing"
	"time"
)

func lag(replayMs float64, valid bool, bytes float64) StandbyLag {
	return StandbyLag{Standby: "r1", ReplayLag: sql.NullFloat64{Float64: replayMs, Valid: valid}, ReplayBytes: bytes}
}

func TestCaughtUpStandbyIsNotBehindWhateverTheLagSays(t *testing.T) {
	for _, l := range []StandbyLag{lag(0, false, 0), lag(4000, true, 0)} {
		if behind, ok := Behind(l); !ok || behind != 0 {
			t.Fatalf("Behind(%+v) = %v, %v; want 0, true", l, behind, ok)
		}
	}
}

func TestUsesReplayLagWhileWALIsLeft(t *testing.T) {
	behind, ok := Behind(lag(5115, true, 626360))
	if !ok || behind != 5115*time.Millisecond {
		t.Fatalf("got %v, %v", behind, ok)
	}
	if WithinLag(lag(5115, true, 626360), time.Second) {
		t.Fatal("a 5 s behind standby passed a 1 s limit")
	}
	if !WithinLag(lag(400, true, 104), time.Second) {
		t.Fatal("a 0.4 s behind standby failed a 1 s limit")
	}
}

func TestBehindWithoutMeasuredLagIsTooFar(t *testing.T) {
	if _, ok := Behind(lag(0, false, 8192)); ok {
		t.Fatal("want ok = false")
	}
	if WithinLag(lag(0, false, 8192), time.Minute) {
		t.Fatal("unknown lag passed the limit")
	}
}
