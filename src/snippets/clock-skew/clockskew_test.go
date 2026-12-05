package clockskew

import (
	"testing"
	"time"
)

func TestLWWMergeLosesTheLaterWriteFromASlowClock(t *testing.T) {
	a := Stamped{Value: "x=1", StampMs: 100, Writer: "a"}
	b := Stamped{Value: "x=2", StampMs: 80, Writer: "b"}
	first := LWWMerge(nil, a)
	if got := LWWMerge(&first, b); got != a {
		t.Fatalf("kept %+v, want %+v", got, a)
	}
	if got := LWWMerge(&a, Stamped{Value: "x=3", StampMs: 100, Writer: "b"}); got.Value != "x=3" {
		t.Fatalf("tie went to %q, want the larger writer", got.Value)
	}
}

func TestLeaseUsesTheMonotonicReading(t *testing.T) {
	start := time.Now()
	l := NewLease(100*time.Millisecond, 10*time.Millisecond)
	l.Requested(start)
	if !l.IsHeld() {
		t.Fatal("fresh lease not held")
	}
	// A start time without a monotonic reading that claims to be 30 s in the future (a wall
	// clock stepped back by 30 s since) keeps the lease held long after it should end.
	stepped := NewLease(100*time.Millisecond, 10*time.Millisecond)
	stepped.Requested(start.Round(0).Add(30 * time.Second))
	time.Sleep(120 * time.Millisecond)
	if l.IsHeld() {
		t.Fatal("lease still held after its duration")
	}
	if !stepped.IsHeld() {
		t.Fatal("wall-clock lease should still look held")
	}
}

func TestCommitWait(t *testing.T) {
	trueTime := int64(100)
	const eps = 55
	now := func() Interval { return Interval{trueTime - eps, trueTime + eps} }
	ts := CommitWait(now, func(ms int64) { trueTime += ms })
	if ts != 155 || trueTime != 211 {
		t.Fatalf("ts=%d visible at %d, want 155 and 211", ts, trueTime)
	}
}
