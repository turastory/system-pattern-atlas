// Package hexagonal places an order through ports and adapters. The use case (PlaceOrder) talks
// to storage and payments only through the OrderStore and Payments interfaces it declares, so a
// test plugs in MemoryStore and a fake, and production plugs in a SQL store and an HTTP client.
// Driving adapters (HTTPHandler, RunCLI) all call the same use case.
package hexagonal

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"sync"
)

// Product is what the store knows about an item.
type Product struct {
	SKU   string
	Price int
	Stock int
}

// Order is what the use case asks the store to keep.
type Order struct {
	SKU      string
	Quantity int
	Total    int
}

// OrderStore is a driven port: where products and orders are kept.
type OrderStore interface {
	FindProduct(ctx context.Context, sku string) (Product, bool, error)
	SaveOrder(ctx context.Context, order Order) (int, error)
}

// Payments is a driven port: who takes the money.
type Payments interface {
	Charge(ctx context.Context, amount int) (bool, error)
}

// Result is the outcome of one order. Reason is set when Status is "rejected".
type Result struct {
	Status  string `json:"status"`
	OrderID int    `json:"orderId,omitempty"`
	Total   int    `json:"total,omitempty"`
	Reason  string `json:"reason,omitempty"`
}

func rejected(reason string) Result { return Result{Status: "rejected", Reason: reason} }

// PlaceOrder is the driving port: the use case, given adapters for its driven ports.
type PlaceOrder struct {
	Store    OrderStore
	Payments Payments
}

// Place checks the order, charges for it and saves it.
func (uc PlaceOrder) Place(ctx context.Context, sku string, quantity int) (Result, error) {
	if quantity <= 0 {
		return rejected("invalid_quantity"), nil
	}
	product, ok, err := uc.Store.FindProduct(ctx, sku)
	if err != nil {
		return Result{}, err
	}
	if !ok {
		return rejected("unknown_sku"), nil
	}
	if product.Stock < quantity {
		return rejected("out_of_stock"), nil
	}
	total := product.Price * quantity
	paid, err := uc.Payments.Charge(ctx, total)
	if err != nil {
		return Result{}, err
	}
	if !paid {
		return rejected("payment_declined"), nil
	}
	id, err := uc.Store.SaveOrder(ctx, Order{SKU: sku, Quantity: quantity, Total: total})
	if err != nil {
		return Result{}, err
	}
	return Result{Status: "placed", OrderID: id, Total: total}, nil
}

// MemoryStore is a driven adapter for tests: products and orders in memory, no database.
type MemoryStore struct {
	mu       sync.Mutex
	products map[string]Product
	orders   []Order
}

// NewMemoryStore copies products into a new store.
func NewMemoryStore(products ...Product) *MemoryStore {
	s := &MemoryStore{products: map[string]Product{}}
	for _, p := range products {
		s.products[p.SKU] = p
	}
	return s
}

// FindProduct returns the product with sku.
func (s *MemoryStore) FindProduct(_ context.Context, sku string) (Product, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p, ok := s.products[sku]
	return p, ok, nil
}

// SaveOrder takes the stock and keeps the order.
func (s *MemoryStore) SaveOrder(_ context.Context, order Order) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p := s.products[order.SKU]
	p.Stock -= order.Quantity
	s.products[order.SKU] = p
	s.orders = append(s.orders, order)
	return len(s.orders), nil
}

// LimitPayments is a driven adapter for tests: it declines charges above Limit.
type LimitPayments struct{ Limit int }

// Charge accepts amounts up to the limit.
func (p LimitPayments) Charge(_ context.Context, amount int) (bool, error) {
	return amount <= p.Limit, nil
}

// HTTPPayments is a driven adapter for the payment service's HTTP API.
type HTTPPayments struct {
	BaseURL string
	Client  *http.Client
}

// Charge posts the amount; any 2xx answer means paid.
func (p HTTPPayments) Charge(ctx context.Context, amount int) (bool, error) {
	body, _ := json.Marshal(map[string]int{"amount": amount})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.BaseURL+"/charges", bytes.NewReader(body))
	if err != nil {
		return false, err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := p.Client.Do(req)
	if err != nil {
		return false, err
	}
	defer res.Body.Close()
	return res.StatusCode/100 == 2, nil
}

// HTTPHandler is a driving adapter: POST /orders with {"sku": ..., "quantity": ...}.
func HTTPHandler(uc PlaceOrder) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			SKU      string `json:"sku"`
			Quantity int    `json:"quantity"`
		}
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		result, err := uc.Place(r.Context(), in.SKU, in.Quantity)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
		status := http.StatusCreated
		if result.Status != "placed" {
			status = http.StatusUnprocessableEntity
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(result)
	})
}

// RunCLI is a driving adapter: arguments `<sku> <quantity>`, result printed as JSON.
func RunCLI(ctx context.Context, uc PlaceOrder, args []string) (string, error) {
	if len(args) != 2 {
		return "", errors.New("usage: order <sku> <quantity>")
	}
	quantity, err := strconv.Atoi(args[1])
	if err != nil {
		return "", fmt.Errorf("quantity: %w", err)
	}
	result, err := uc.Place(ctx, args[0], quantity)
	if err != nil {
		return "", err
	}
	out, err := json.Marshal(result)
	return string(out), err
}
