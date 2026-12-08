package testpyramid

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Unit tests: the pricing rules through Price, the function callers use. They don't name the
// steps inside it, so restructuring those steps doesn't break them.
func TestUnitPrice(t *testing.T) {
	cases := []struct {
		name   string
		coupon string
		items  []Item
		want   Breakdown
	}{
		{"sums items", "", []Item{{"a", 10_000, 2}, {"b", 5_000, 2}}, Breakdown{30_000, 0, 3_000, 33_000}},
		{"SAVE10", "SAVE10", []Item{{"a", 20_000, 2}}, Breakdown{40_000, 4_000, 3_000, 39_000}},
		{"discount capped", "SAVE20", []Item{{"a", 20_000, 2}}, Breakdown{40_000, 5_000, 3_000, 38_000}},
		{"below free shipping", "", []Item{{"a", 49_000, 1}}, Breakdown{49_000, 0, 3_000, 52_000}},
		{"free shipping at threshold", "", []Item{{"a", 50_000, 1}}, Breakdown{50_000, 0, 0, 50_000}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := Price(c.items, c.coupon)
			if err != nil || got != c.want {
				t.Fatalf("Price = %+v, %v; want %+v", got, err, c.want)
			}
		})
	}
}

func TestUnitPriceRejects(t *testing.T) {
	cases := []struct {
		name   string
		coupon string
		items  []Item
		want   error
	}{
		{"empty cart", "", nil, ErrEmptyCart},
		{"zero quantity", "", []Item{{"a", 10_000, 0}}, ErrBadQty},
		{"unknown coupon", "FREE99", []Item{{"a", 10_000, 1}}, ErrUnknownCoupon},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, err := Price(c.items, c.coupon); !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
		})
	}
}

// End-to-end test: one request through a real HTTP server, checking the wiring the unit tests
// can't see (JSON field names, status codes). -short skips it so the fast stage runs first.
func TestE2EPlaceOrder(t *testing.T) {
	if testing.Short() {
		t.Skip("end-to-end test; runs in the e2e stage")
	}
	srv := httptest.NewServer(Handler())
	defer srv.Close()

	res, err := http.Post(srv.URL+"/orders", "application/json",
		strings.NewReader(`{"items":[{"sku":"a","price":20000,"qty":2}],"coupon":"SAVE10"}`))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var got Breakdown
	if err := json.NewDecoder(res.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if res.StatusCode != http.StatusCreated || got.Total != 39_000 {
		t.Fatalf("status %d, body %+v; want 201 with total 39000", res.StatusCode, got)
	}

	res, err = http.Post(srv.URL+"/orders", "application/json",
		strings.NewReader(`{"items":[{"sku":"a","price":10000,"qty":1}],"coupon":"FREE99"}`))
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("unknown coupon: status %d, want 400", res.StatusCode)
	}
}
