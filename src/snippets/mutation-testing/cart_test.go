package mutationtesting

import "testing"

func TestSubtotal(t *testing.T) {
	for _, c := range []struct {
		name  string
		lines []Line
		want  int
	}{
		{"skips qty 0", []Line{{Price: 1_000, Qty: 2}, {Price: 500, Qty: 0}}, 2_000},
		{"skips qty -1", []Line{{Price: 1_000, Qty: 2}, {Price: 500, Qty: -1}}, 2_000},
		{"empty", nil, 0},
	} {
		if got := Subtotal(c.lines); got != c.want {
			t.Errorf("%s: got %d, want %d", c.name, got, c.want)
		}
	}
}

func TestShippingBoundary(t *testing.T) {
	for _, c := range []struct {
		amount   int
		isMember bool
		want     int
	}{
		{49_999, false, 3_000},
		{49_999, true, 1_500},
		{50_000, false, 0},
		{50_000, true, 0},
	} {
		if got := Shipping(c.amount, c.isMember); got != c.want {
			t.Errorf("Shipping(%d, %v) = %d, want %d", c.amount, c.isMember, got, c.want)
		}
	}
}

func TestApplyCoupon(t *testing.T) {
	for _, c := range []struct {
		rate float64
		want int
	}{{0, 10_000}, {0.1, 9_000}, {0.5, 5_000}} {
		if got, err := ApplyCoupon(10_000, c.rate); err != nil || got != c.want {
			t.Errorf("ApplyCoupon(10000, %v) = %d, %v; want %d", c.rate, got, err, c.want)
		}
	}
	for _, rate := range []float64{-0.01, 0.51} {
		if _, err := ApplyCoupon(10_000, rate); err == nil {
			t.Errorf("ApplyCoupon(10000, %v) should fail", rate)
		}
	}
}

func TestTotal(t *testing.T) {
	if got, err := Total([]Line{{Price: 20_000, Qty: 1}}, true, 0.1); err != nil || got != 19_500 {
		t.Errorf("member total = %d, %v; want 19500", got, err)
	}
	if got, err := Total([]Line{{Price: 60_000, Qty: 1}}, false, 0.1); err != nil || got != 54_000 {
		t.Errorf("total over the minimum = %d, %v; want 54000", got, err)
	}
	if _, err := Total(nil, false, 0.9); err == nil {
		t.Error("Total should pass the coupon error on")
	}
}
