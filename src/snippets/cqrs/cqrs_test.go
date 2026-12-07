package cqrs

import (
	"context"
	"sync"
	"testing"
	"time"
)

var lines = []Line{
	{ProductID: 2, ProductName: "product-0002", Quantity: 1, UnitPrice: 1_074},
	{ProductID: 7, ProductName: "product-0007", Quantity: 2, UnitPrice: 1_259},
}

func TestReadModelLagsUntilProjected(t *testing.T) {
	w, r := NewWriteModel(), NewReadModel()
	id, pos := w.PlaceOrder(42, lines)
	if r.Has(id) {
		t.Fatal("the read model saw the order before the projector ran")
	}
	if got := Project(w, r, 100); got != pos {
		t.Fatalf("checkpoint %d, want %d", got, pos)
	}
	got := r.MyOrders(42, 20)
	if len(got) != 1 || got[0].ItemCount != 3 || got[0].Total != 3_592 ||
		got[0].ProductNames != "product-0002, product-0007" {
		t.Fatalf("got %+v", got)
	}
}

// Writers and a polling projector run at once; every writer that waits for its position
// then reads its own order. Run with -count=10 -cpu 1,2,4.
func TestWaitForPositionReadsYourWrite(t *testing.T) {
	w, r := NewWriteModel(), NewReadModel()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go RunProjector(ctx, w, r, time.Millisecond, 10)
	var wg sync.WaitGroup
	for c := int64(1); c <= 8; c++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < 20; i++ {
				id, pos := w.PlaceOrder(c, lines)
				wait, done := context.WithTimeout(ctx, 5*time.Second)
				ok := r.WaitFor(wait, pos)
				done()
				if !ok || !r.Has(id) {
					t.Errorf("customer %d order %d not readable after waiting (ok=%v)", c, id, ok)
					return
				}
			}
		}()
	}
	wg.Wait()
	for c := int64(1); c <= 8; c++ {
		if n := len(r.MyOrders(c, 100)); n != 20 {
			t.Fatalf("customer %d has %d orders, want 20", c, n)
		}
	}
}

func TestWaitForGivesUpWhenTheProjectorIsStopped(t *testing.T) {
	w, r := NewWriteModel(), NewReadModel()
	_, pos := w.PlaceOrder(1, lines)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if r.WaitFor(ctx, pos) {
		t.Fatal("WaitFor reported the position as reached")
	}
}
