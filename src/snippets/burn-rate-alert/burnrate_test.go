package burnratealert

import (
	"math"
	"testing"
)

const slo = 0.999

func near(a, b float64) bool { return math.Abs(a-b) < 1e-9 }

func TestBudgetShares(t *testing.T) {
	if !near(BudgetSpent(14.4, 1), 0.02) || !near(BudgetSpent(6, 6), 0.05) || !near(BudgetSpent(1, 72), 0.1) {
		t.Fatal("the Workbook's pairs should spend 2%, 5% and 10% of the budget")
	}
	if !near(BurnRate(0.2, slo), 200) {
		t.Fatalf("BurnRate(20%%) = %v, want 200", BurnRate(0.2, slo))
	}
}

func TestDecide(t *testing.T) {
	quiet := Ratios{R5m: 0.0002, R30m: 0.0002, R1h: 0.0002, R6h: 0.0002, R3d: 0.0002}
	cases := []struct {
		name string
		r    Ratios
		want Severity
	}{
		{"quiet", quiet, None},
		{"sharp outage", Ratios{R5m: 0.2, R30m: 0.2, R1h: 0.05, R6h: 0.01, R3d: 0.001}, Page},
		{"sharp outage over, 5m clean, 30m not yet", Ratios{R5m: 0, R30m: 0.1, R1h: 0.1, R6h: 0.017, R3d: 0.001}, Page},
		{"both short windows clean", Ratios{R5m: 0, R30m: 0, R1h: 0.1, R6h: 0.017, R3d: 0.001}, None},
		{"slow leak, burn rate 8", Ratios{R5m: 0.008, R30m: 0.008, R1h: 0.008, R6h: 0.0075, R3d: 0.002}, Page},
		{"steady burn rate 1.5", Ratios{R5m: 0.0015, R30m: 0.0015, R1h: 0.0015, R6h: 0.0015, R3d: 0.0015}, Ticket},
	}
	for _, c := range cases {
		if got := Decide(c.r, slo); got != c.want {
			t.Errorf("%s: Decide = %q, want %q", c.name, got, c.want)
		}
	}
}
