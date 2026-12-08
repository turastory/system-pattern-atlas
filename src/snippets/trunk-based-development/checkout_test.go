package trunkbaseddevelopment

import "testing"

var lamps = []Item{{SKU: "lamp", Cents: 25000, Qty: 2}}

func TestCouponIsIgnoredWhileTheFlagIsOff(t *testing.T) {
	off := Checkout{Pricer: LinePricer{}}
	if got := off.Total(lamps, "SAVE90"); got != 50000 {
		t.Fatalf("flag off: total = %d, want 50000", got)
	}
}

func TestCouponIsCappedWhenTheFlagIsOn(t *testing.T) {
	on := Checkout{Flags: FlagsFrom(env{"SHOP_COUPONS": "on"}.get), Pricer: LinePricer{}}
	for code, want := range map[string]int{"SAVE10": 45000, "SAVE90": 35000, "FREE": 50000} {
		if got := on.Total(lamps, code); got != want {
			t.Errorf("%s: total = %d, want %d", code, got, want)
		}
	}
}

func TestFlagsDefaultOff(t *testing.T) {
	if FlagsFrom(env{}.get).Coupons {
		t.Fatal("Coupons is on without SHOP_COUPONS=on")
	}
}

// Before the switch, the new pricer must agree with the old one wherever the new rule does not
// apply: below MinQty and on totals in whole 10 cents.
func TestBulkPricerAgreesBelowMinQty(t *testing.T) {
	bulk := BulkPricer{MinQty: 3, PercentOff: 10}
	carts := [][]Item{
		lamps,
		{{SKU: "pen", Cents: 1500, Qty: 2}, {SKU: "ink", Cents: 4000, Qty: 1}},
		{},
	}
	for _, cart := range carts {
		if old, next := (LinePricer{}).Total(cart), bulk.Total(cart); old != next {
			t.Errorf("%v: LinePricer %d, BulkPricer %d", cart, old, next)
		}
	}
}

func TestBulkPricerTakesTheBulkDiscount(t *testing.T) {
	bulk := BulkPricer{MinQty: 3, PercentOff: 10}
	got := bulk.Total([]Item{{SKU: "pen", Cents: 1500, Qty: 3}, {SKU: "ink", Cents: 999, Qty: 1}})
	if got != 5040 {
		t.Fatalf("total = %d, want 4050 + 999 rounded down to 5040", got)
	}
}

// Switching the pricer is one field; the checkout code does not change.
func TestSwitchingThePricer(t *testing.T) {
	cart := []Item{{SKU: "pen", Cents: 1500, Qty: 3}}
	before := Checkout{Pricer: LinePricer{}}.Total(cart, "")
	after := Checkout{Pricer: BulkPricer{MinQty: 3, PercentOff: 10}}.Total(cart, "")
	if before != 4500 || after != 4050 {
		t.Fatalf("before %d, after %d; want 4500 and 4050", before, after)
	}
}

type env map[string]string

func (e env) get(key string) string { return e[key] }
