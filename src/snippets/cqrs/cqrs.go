// Package cqrs separates the order write model from a read model built by a projector.
// A command stores the order and its OrderPlaced event together; the projector applies
// events in position order to denormalized rows; a reader that must see its own write
// waits until the projector's checkpoint reaches the command's position.
// read-model.sql is the same read side in PostgreSQL.
package cqrs

import (
	"context"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"
)

type Line struct {
	ProductID   int64
	ProductName string
	Quantity    int64
	UnitPrice   int64
}

type OrderPlaced struct {
	Position   int64
	OrderID    int64
	CustomerID int64
	PlacedAt   time.Time
	Lines      []Line
}

// WriteModel holds orders and the event log; PlaceOrder changes both under one lock.
type WriteModel struct {
	mu     sync.Mutex
	orders map[int64][]Line
	log    []OrderPlaced
}

func NewWriteModel() *WriteModel { return &WriteModel{orders: map[int64][]Line{}} }

// PlaceOrder is the command. It returns the order id and its event's position.
func (w *WriteModel) PlaceOrder(customerID int64, lines []Line) (orderID, position int64) {
	w.mu.Lock()
	defer w.mu.Unlock()
	orderID = int64(len(w.orders) + 1)
	w.orders[orderID] = slices.Clone(lines)
	position = int64(len(w.log) + 1)
	w.log = append(w.log, OrderPlaced{position, orderID, customerID, time.Now(), slices.Clone(lines)})
	return orderID, position
}

// EventsAfter returns up to limit events after position.
func (w *WriteModel) EventsAfter(position int64, limit int) []OrderPlaced {
	w.mu.Lock()
	defer w.mu.Unlock()
	end := min(int(position)+limit, len(w.log))
	if int(position) >= end {
		return nil
	}
	return slices.Clone(w.log[position:end])
}

type OrderSummary struct {
	OrderID      int64
	CustomerID   int64
	PlacedAt     time.Time
	ItemCount    int64
	Total        int64
	ProductNames string
}

// ReadModel holds one row per order and the checkpoint of the projection that fills it.
type ReadModel struct {
	mu         sync.Mutex
	moved      *sync.Cond
	rows       map[int64]OrderSummary
	checkpoint int64
}

func NewReadModel() *ReadModel {
	r := &ReadModel{rows: map[int64]OrderSummary{}}
	r.moved = sync.NewCond(&r.mu)
	return r
}

// MyOrders is the query: the customer's latest orders, no joins.
func (r *ReadModel) MyOrders(customerID int64, limit int) []OrderSummary {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []OrderSummary
	for _, row := range r.rows {
		if row.CustomerID == customerID {
			out = append(out, row)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].PlacedAt.After(out[j].PlacedAt) })
	return out[:min(limit, len(out))]
}

func (r *ReadModel) Has(orderID int64) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	_, ok := r.rows[orderID]
	return ok
}

// Project applies up to batch events after the checkpoint and returns the new checkpoint.
func Project(w *WriteModel, r *ReadModel, batch int) int64 {
	r.mu.Lock()
	from := r.checkpoint
	r.mu.Unlock()
	events := w.EventsAfter(from, batch)
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, e := range events {
		if _, done := r.rows[e.OrderID]; !done {
			s := OrderSummary{OrderID: e.OrderID, CustomerID: e.CustomerID, PlacedAt: e.PlacedAt}
			var names []string
			for _, l := range e.Lines {
				s.ItemCount += l.Quantity
				s.Total += l.Quantity * l.UnitPrice
				names = append(names, l.ProductName)
			}
			sort.Strings(names)
			s.ProductNames = strings.Join(names, ", ")
			r.rows[e.OrderID] = s
		}
		r.checkpoint = e.Position
	}
	r.moved.Broadcast()
	return r.checkpoint
}

// RunProjector polls every interval until ctx ends. Only one projector runs per read model.
func RunProjector(ctx context.Context, w *WriteModel, r *ReadModel, interval time.Duration, batch int) {
	t := time.NewTicker(interval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			Project(w, r, batch)
		}
	}
}

// WaitFor blocks until the checkpoint reaches position or ctx ends, and reports which.
func (r *ReadModel) WaitFor(ctx context.Context, position int64) bool {
	stop := context.AfterFunc(ctx, func() {
		r.mu.Lock()
		defer r.mu.Unlock()
		r.moved.Broadcast()
	})
	defer stop()
	r.mu.Lock()
	defer r.mu.Unlock()
	for r.checkpoint < position {
		if ctx.Err() != nil {
			return false
		}
		r.moved.Wait()
	}
	return true
}
