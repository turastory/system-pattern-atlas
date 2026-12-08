// Package testpyramid prices a cart and serves it over HTTP. The tests keep the pyramid shape:
// many unit tests of Price, one end-to-end test through a real HTTP server.
package testpyramid

import (
	"encoding/json"
	"errors"
	"net/http"
)

type Item struct {
	SKU      string `json:"sku"`
	PriceWon int    `json:"price"`
	Qty      int    `json:"qty"`
}

type Breakdown struct {
	Subtotal int `json:"subtotal"`
	Discount int `json:"discount"`
	Shipping int `json:"shipping"`
	Total    int `json:"total"`
}

const (
	DiscountCap      = 5_000
	ShippingFee      = 3_000
	FreeShippingFrom = 50_000
)

var (
	ErrEmptyCart     = errors.New("empty cart")
	ErrBadQty        = errors.New("quantity must be 1 to 99")
	ErrUnknownCoupon = errors.New("unknown coupon")
)

var couponRates = map[string]int{"": 0, "SAVE10": 10, "SAVE20": 20}

// Price applies the coupon, caps the discount, and adds shipping below FreeShippingFrom.
func Price(items []Item, coupon string) (Breakdown, error) {
	if len(items) == 0 {
		return Breakdown{}, ErrEmptyCart
	}
	var b Breakdown
	for _, it := range items {
		if it.Qty < 1 || it.Qty > 99 {
			return Breakdown{}, ErrBadQty
		}
		b.Subtotal += it.PriceWon * it.Qty
	}
	rate, ok := couponRates[coupon]
	if !ok {
		return Breakdown{}, ErrUnknownCoupon
	}
	b.Discount = min(b.Subtotal*rate/100, DiscountCap)
	if b.Subtotal-b.Discount < FreeShippingFrom {
		b.Shipping = ShippingFee
	}
	b.Total = b.Subtotal - b.Discount + b.Shipping
	return b, nil
}

// Handler serves POST /orders: {"items": [...], "coupon": "SAVE10"} to 201 with the breakdown,
// or 400 with {"error": ...}.
func Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /orders", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Items  []Item `json:"items"`
			Coupon string `json:"coupon"`
		}
		w.Header().Set("Content-Type", "application/json")
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "bad json"})
			return
		}
		b, err := Price(req.Items, req.Coupon)
		if err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(b)
	})
	return mux
}
