// Package trunkbaseddevelopment shows the two ways unfinished work merges into trunk every day
// without reaching users. A feature flag keeps a new feature off: Checkout applies coupons only
// when Flags.Coupons is on. Branch by abstraction replaces code that everyone calls: Checkout
// asks a Pricer, so the new BulkPricer can be written and tested next to LinePricer and switched
// on in one small commit. The trunk-based-development entry merged its recorded git history this
// way (research/verify/trunk-based-development, lab ops.mjs); this file is the same logic in one
// place.
package trunkbaseddevelopment

import (
	"strconv"
	"strings"
)

// Item is one line of a cart.
type Item struct {
	SKU   string
	Cents int
	Qty   int
}

// Flags turn unfinished features on. Read them once at startup; production keeps Coupons off
// until the coupon feature is released, and the flag is deleted after that.
type Flags struct {
	Coupons bool
}

// FlagsFrom reads the flags from the environment: SHOP_COUPONS=on.
func FlagsFrom(getenv func(string) string) Flags {
	return Flags{Coupons: getenv("SHOP_COUPONS") == "on"}
}

// Pricer prices the lines of a cart: the abstraction branch by abstraction puts around the
// code being replaced.
type Pricer interface {
	Total(items []Item) int
}

// LinePricer is the old pricing: the sum of cents times quantity.
type LinePricer struct{}

func (LinePricer) Total(items []Item) int {
	sum := 0
	for _, it := range items {
		sum += it.Cents * it.Qty
	}
	return sum
}

// BulkPricer is the new pricing: MinQty or more of an item take PercentOff off the line, and
// the total rounds down to 10 cents.
type BulkPricer struct {
	MinQty     int
	PercentOff int
}

func (p BulkPricer) Total(items []Item) int {
	sum := 0
	for _, it := range items {
		cents := it.Cents * it.Qty
		if it.Qty >= p.MinQty {
			cents -= cents * p.PercentOff / 100
		}
		sum += cents
	}
	return sum / 10 * 10
}

// MaxCouponPercent caps a coupon.
const MaxCouponPercent = 30

// CouponPercent is the discount a code gives: SAVE10 gives 10, an unknown code 0, at most
// MaxCouponPercent.
func CouponPercent(code string) int {
	n, err := strconv.Atoi(strings.TrimPrefix(code, "SAVE"))
	if !strings.HasPrefix(code, "SAVE") || err != nil || n < 0 {
		return 0
	}
	return min(n, MaxCouponPercent)
}

// Checkout prices a cart with the pricer in use and, when the flag is on, a coupon.
type Checkout struct {
	Flags  Flags
	Pricer Pricer
}

func (c Checkout) Total(items []Item, coupon string) int {
	total := c.Pricer.Total(items)
	if c.Flags.Coupons {
		total -= total * CouponPercent(coupon) / 100
	}
	return total
}
