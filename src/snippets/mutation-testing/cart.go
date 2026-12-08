// Package mutationtesting is the lab's cart in Go: free shipping from 50,000 won, a lower fee
// for members, a coupon of at most 50 percent. cart_test.go checks both sides of every boundary,
// which is what kills the boundary mutants (>= to >, < to <=) a mutation tool makes. Subtotal's
// qty <= 0 check keeps one equivalent mutant: with qty < 0 a line of qty 0 still adds 0.
package mutationtesting

import (
	"fmt"
	"math"
)

type Line struct {
	Price int
	Qty   int
}

const (
	FreeShippingMin   = 50_000
	ShippingFee       = 3_000
	MemberShippingFee = 1_500
	MaxCouponRate     = 0.5
)

func Subtotal(lines []Line) int {
	sum := 0
	for _, line := range lines {
		if line.Qty <= 0 {
			continue
		}
		sum += line.Price * line.Qty
	}
	return sum
}

func Shipping(amount int, isMember bool) int {
	if amount >= FreeShippingMin {
		return 0
	}
	if isMember {
		return MemberShippingFee
	}
	return ShippingFee
}

func ApplyCoupon(amount int, rate float64) (int, error) {
	if rate < 0 || rate > MaxCouponRate {
		return 0, fmt.Errorf("coupon rate %v is out of range", rate)
	}
	return int(math.Round(float64(amount) * (1 - rate))), nil
}

func Total(lines []Line, isMember bool, couponRate float64) (int, error) {
	discounted, err := ApplyCoupon(Subtotal(lines), couponRate)
	if err != nil {
		return 0, err
	}
	return discounted + Shipping(discounted, isMember), nil
}
