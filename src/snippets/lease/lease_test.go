package lease

import (
	"testing"
	"time"
)

var timing = Timing{TTL: 3 * time.Second, RenewEvery: time.Second, Margin: 500 * time.Millisecond}

func TestCountsFromSendTime(t *testing.T) {
	h, err := NewHolder(timing)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	sent := start
	h.Renewed(sent)
	serverExpiry := sent.Add(timing.TTL)
	if !h.Valid(serverExpiry.Add(-timing.Margin - time.Millisecond)) {
		t.Fatal("want valid just before the local deadline")
	}
	if h.Valid(serverExpiry.Add(-timing.Margin)) || h.Valid(serverExpiry) {
		t.Fatal("want invalid from the local deadline on")
	}
}

func TestIgnoresOlderRenewal(t *testing.T) {
	h, _ := NewHolder(timing)
	start := time.Now()
	h.Renewed(start.Add(2 * time.Second))
	h.Renewed(start.Add(time.Second))
	if got := h.ValidUntil().Sub(start); got != 4500*time.Millisecond {
		t.Fatalf("ValidUntil = start + %v", got)
	}
}

func TestToleratedStall(t *testing.T) {
	fast := Timing{TTL: 3 * time.Second, RenewEvery: time.Second}
	slow := Timing{TTL: 3 * time.Second, RenewEvery: 2500 * time.Millisecond}
	stall := 1500 * time.Millisecond
	if !(stall < fast.ToleratedStall()) || stall < slow.ToleratedStall() {
		t.Fatalf("tolerated stalls %v, %v", fast.ToleratedStall(), slow.ToleratedStall())
	}
}

func TestCheck(t *testing.T) {
	if timing.Check() != nil {
		t.Fatal("timing rejected")
	}
	if (Timing{TTL: 3 * time.Second, RenewEvery: 2500 * time.Millisecond, Margin: 500 * time.Millisecond}).Check() == nil {
		t.Fatal("interval that does not fit accepted")
	}
}
