// Package repository keeps SQL behind a collection-like interface. Domain code (PlaceOrder) is
// written against CustomerRepository and OrderRepository; SQLCustomerRepository talks to the
// database, and MemoryCustomerRepository is the fake that tests use without one.
package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
)

type Customer struct {
	ID    int64
	Name  string
	Email string
	Tier  string
}

type Order struct {
	ID         int64
	CustomerID int64
	TotalCents int64
}

// ErrNotFound is returned when no customer has the given key.
var ErrNotFound = errors.New("not found")

type CustomerRepository interface {
	ByID(ctx context.Context, id int64) (Customer, error)
	// ByIDs loads many customers with one call, for screens that list orders.
	ByIDs(ctx context.Context, ids []int64) (map[int64]Customer, error)
	Add(ctx context.Context, c Customer) (Customer, error)
}

type OrderRepository interface {
	Add(ctx context.Context, o Order) (Order, error)
}

var discountPercent = map[string]int64{"basic": 0, "gold": 10}

// PlaceOrder is domain logic: it knows the interfaces, not the tables.
func PlaceOrder(ctx context.Context, customers CustomerRepository, orders OrderRepository, customerID, subtotalCents int64) (Order, error) {
	c, err := customers.ByID(ctx, customerID)
	if err != nil {
		return Order{}, fmt.Errorf("place order: %w", err)
	}
	total := subtotalCents * (100 - discountPercent[c.Tier]) / 100
	return orders.Add(ctx, Order{CustomerID: c.ID, TotalCents: total})
}

// SQLCustomerRepository is the only code that names the customers table's columns.
type SQLCustomerRepository struct{ DB *sql.DB }

func (r SQLCustomerRepository) ByID(ctx context.Context, id int64) (Customer, error) {
	var c Customer
	err := r.DB.QueryRowContext(ctx,
		"SELECT id, name, email, tier FROM customers WHERE id = ?", id,
	).Scan(&c.ID, &c.Name, &c.Email, &c.Tier)
	if errors.Is(err, sql.ErrNoRows) {
		return Customer{}, ErrNotFound
	}
	return c, err
}

func (r SQLCustomerRepository) ByIDs(ctx context.Context, ids []int64) (map[int64]Customer, error) {
	out := make(map[int64]Customer, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	query := "SELECT id, name, email, tier FROM customers WHERE id IN (?" + strings.Repeat(",?", len(ids)-1) + ")"
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	rows, err := r.DB.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var c Customer
		if err := rows.Scan(&c.ID, &c.Name, &c.Email, &c.Tier); err != nil {
			return nil, err
		}
		out[c.ID] = c
	}
	return out, rows.Err()
}

func (r SQLCustomerRepository) Add(ctx context.Context, c Customer) (Customer, error) {
	res, err := r.DB.ExecContext(ctx,
		"INSERT INTO customers (name, email, tier) VALUES (?, ?, ?)", c.Name, c.Email, c.Tier)
	if err != nil {
		return Customer{}, err
	}
	c.ID, err = res.LastInsertId()
	return c, err
}

// MemoryCustomerRepository is an in-memory fake with the same behaviour.
type MemoryCustomerRepository struct {
	mu   sync.Mutex
	rows map[int64]Customer
	// Calls counts every method call, so a test can see one ByIDs instead of one ByID per order.
	Calls int
}

func NewMemoryCustomerRepository() *MemoryCustomerRepository {
	return &MemoryCustomerRepository{rows: map[int64]Customer{}}
}

func (m *MemoryCustomerRepository) ByID(_ context.Context, id int64) (Customer, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.Calls++
	c, ok := m.rows[id]
	if !ok {
		return Customer{}, ErrNotFound
	}
	return c, nil
}

func (m *MemoryCustomerRepository) ByIDs(_ context.Context, ids []int64) (map[int64]Customer, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.Calls++
	out := make(map[int64]Customer, len(ids))
	for _, id := range ids {
		if c, ok := m.rows[id]; ok {
			out[id] = c
		}
	}
	return out, nil
}

func (m *MemoryCustomerRepository) Add(_ context.Context, c Customer) (Customer, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.Calls++
	for _, row := range m.rows {
		if row.Email == c.Email {
			return Customer{}, fmt.Errorf("email taken: %s", c.Email)
		}
	}
	c.ID = int64(len(m.rows) + 1)
	m.rows[c.ID] = c
	return c, nil
}

// MemoryOrderRepository keeps orders in a slice.
type MemoryOrderRepository struct {
	mu   sync.Mutex
	rows []Order
}

func (m *MemoryOrderRepository) Add(_ context.Context, o Order) (Order, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	o.ID = int64(len(m.rows) + 1)
	m.rows = append(m.rows, o)
	return o, nil
}

// CustomerNames returns each order's customer name with one ByIDs call. Calling ByID inside the
// loop instead would make one repository call, and one query, per order.
func CustomerNames(ctx context.Context, customers CustomerRepository, orders []Order) ([]string, error) {
	seen := map[int64]bool{}
	var ids []int64
	for _, o := range orders {
		if !seen[o.CustomerID] {
			seen[o.CustomerID] = true
			ids = append(ids, o.CustomerID)
		}
	}
	sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
	byID, err := customers.ByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	names := make([]string, len(orders))
	for i, o := range orders {
		names[i] = byID[o.CustomerID].Name
	}
	return names, nil
}

var (
	_ CustomerRepository = SQLCustomerRepository{}
	_ CustomerRepository = (*MemoryCustomerRepository)(nil)
	_ OrderRepository    = (*MemoryOrderRepository)(nil)
)
