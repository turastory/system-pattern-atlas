package errorbudget

import (
	"testing"
	"time"
)

func TestAllowed(t *testing.T) {
	if got := Allowed(0.999, 3_000_000); got != 3000 {
		t.Fatalf("Allowed(99.9%%, 3M) = %v, want 3000", got)
	}
	if got := Downtime(0.999, 30*24*time.Hour); got != 43*time.Minute+12*time.Second {
		t.Fatalf("Downtime(99.9%%, 30d) = %v, want 43m12s", got)
	}
	if got := Downtime(0.9999, 365*24*time.Hour); got != 52*time.Minute+33*time.Second+600*time.Millisecond {
		t.Fatalf("Downtime(99.99%%, 365d) = %v, want 52m33.6s", got)
	}
}

func TestPolicyFreezesFeaturesOnceSpent(t *testing.T) {
	// The recorded run's window: 99% over 28,000 requests allows 280 bad ones.
	within := Ledger{Objective: 0.99, Eligible: 28_000, Bad: 240}
	spent := Ledger{Objective: 0.99, Eligible: 28_000, Bad: 300}
	if !Decide(within, Feature) {
		t.Fatal("a feature should ship while budget remains")
	}
	if Decide(spent, Feature) {
		t.Fatal("a feature should wait once the budget is spent")
	}
	if !Decide(spent, P0Fix) || !Decide(spent, SecurityFix) {
		t.Fatal("P0 and security fixes should still ship")
	}
	if r := spent.Remaining(); r > -0.07 || r < -0.08 {
		t.Fatalf("Remaining = %v, want about -0.071", r)
	}
}

func TestPostmortemOverOneFifth(t *testing.T) {
	l := Ledger{Objective: 0.99, Eligible: 28_000}
	if NeedsPostmortem(l, 56) {
		t.Fatal("exactly 20% does not need a postmortem")
	}
	if !NeedsPostmortem(l, 57) {
		t.Fatal("more than 20% needs a postmortem")
	}
}
