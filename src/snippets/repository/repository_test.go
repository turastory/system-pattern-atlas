package repository

import (
	"context"
	"errors"
	"testing"
)

func TestPlaceOrderRunsWithoutADatabase(t *testing.T) {
	ctx := context.Background()
	customers := NewMemoryCustomerRepository()
	orders := &MemoryOrderRepository{}
	bo, err := customers.Add(ctx, Customer{Name: "Bo", Email: "bo@example.com", Tier: "gold"})
	if err != nil {
		t.Fatal(err)
	}
	order, err := PlaceOrder(ctx, customers, orders, bo.ID, 10_000)
	if err != nil {
		t.Fatal(err)
	}
	if order.TotalCents != 9_000 {
		t.Fatalf("total = %d, want 9000", order.TotalCents)
	}
	if _, err := PlaceOrder(ctx, customers, orders, 99, 1); !errors.Is(err, ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

func TestFakeKeepsTheUniqueEmailRule(t *testing.T) {
	ctx := context.Background()
	customers := NewMemoryCustomerRepository()
	if _, err := customers.Add(ctx, Customer{Name: "Ann", Email: "ann@example.com"}); err != nil {
		t.Fatal(err)
	}
	if _, err := customers.Add(ctx, Customer{Name: "Ann 2", Email: "ann@example.com"}); err == nil {
		t.Fatal("second customer with the same email was accepted")
	}
}

func TestCustomerNamesMakesOneCallForAPage(t *testing.T) {
	ctx := context.Background()
	customers := NewMemoryCustomerRepository()
	var page []Order
	for i := range 50 {
		c, err := customers.Add(ctx, Customer{Name: string(rune('A' + i%26)), Email: string(rune('a'+i%26)) + string(rune('0'+i/26)) + "@example.com"})
		if err != nil {
			t.Fatal(err)
		}
		page = append(page, Order{ID: int64(i + 1), CustomerID: c.ID})
	}
	customers.Calls = 0
	names, err := CustomerNames(ctx, customers, page)
	if err != nil {
		t.Fatal(err)
	}
	if len(names) != 50 || names[0] != "A" {
		t.Fatalf("names = %v", names)
	}
	if customers.Calls != 1 {
		t.Fatalf("repository calls = %d, want 1 (not one per order)", customers.Calls)
	}
}
