package duplicateprocessing

import "testing"

func TestPollBudget(t *testing.T) {
	cases := []struct {
		budget PollBudget
		fits   bool
	}{
		{PollBudget{3, 1000, 2500}, false}, // the verified run that never committed
		{PollBudget{2, 1000, 2500}, true},
		{PollBudget{3, 1000, 3000}, false}, // ending exactly at the deadline is too slow
		{PollBudget{50, 3000, 300000}, true},
	}
	for _, c := range cases {
		if got := c.budget.Fits(); got != c.fits {
			t.Errorf("%+v.Fits() = %v, want %v", c.budget, got, c.fits)
		}
	}
	for _, c := range []struct{ slow, interval, want int }{
		{1000, 2500, 2}, {1000, 3000, 2}, {3000, 300000, 99}, {10000, 5000, 1},
	} {
		if got := MaxRecordsThatFit(c.slow, c.interval); got != c.want {
			t.Errorf("MaxRecordsThatFit(%d, %d) = %d, want %d", c.slow, c.interval, got, c.want)
		}
	}
}

func TestChargeLedgerWithoutKey(t *testing.T) {
	l := NewChargeLedger()
	l.Charge("o-1", "")
	l.Charge("o-1", "")
	l.Charge("o-2", "")
	if l.TimesCharged("o-1") != 2 || l.DuplicateCharges() != 1 {
		t.Fatalf("o-1 charged %d times, %d duplicates; want 2 and 1", l.TimesCharged("o-1"), l.DuplicateCharges())
	}
}

func TestChargeLedgerWithKey(t *testing.T) {
	l := NewChargeLedger()
	key := IdempotencyKeyFor("o-1")
	if got := l.Charge("o-1", key); got != Charged {
		t.Fatalf("first charge = %s", got)
	}
	if got := l.Charge("o-1", key); got != Replayed {
		t.Fatalf("second charge = %s", got)
	}
	if l.TimesCharged("o-1") != 1 || l.DuplicateCharges() != 0 {
		t.Fatalf("o-1 charged %d times; want 1", l.TimesCharged("o-1"))
	}
	if key != "charge:o-1" {
		t.Fatalf("key = %s", key)
	}
}
