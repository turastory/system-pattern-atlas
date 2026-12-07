package observer

import (
	"fmt"
	"reflect"
	"sync"
	"testing"
)

type orderPlaced struct {
	ID    string
	Cents int64
}

func TestNotifyInOrderUntilUnsubscribed(t *testing.T) {
	var s Subject[orderPlaced]
	var log []string
	s.Subscribe(func(e orderPlaced) { log = append(log, "email "+e.ID) })
	stop := s.Subscribe(func(e orderPlaced) { log = append(log, fmt.Sprint("loyalty ", e.Cents/100)) })
	s.Notify(orderPlaced{"A1", 12_000})
	stop()
	stop()
	s.Notify(orderPlaced{"A2", 3_000})
	want := []string{"email A1", "loyalty 120", "email A2"}
	if !reflect.DeepEqual(log, want) {
		t.Fatalf("got %v, want %v", log, want)
	}
	if s.Len() != 1 {
		t.Fatalf("len %d", s.Len())
	}
}

func TestPanickingSubscriberDoesNotStopTheRest(t *testing.T) {
	var s Subject[orderPlaced]
	var called []string
	s.Subscribe(func(orderPlaced) { called = append(called, "email") })
	s.Subscribe(func(orderPlaced) {
		called = append(called, "analytics")
		panic("analytics down")
	})
	s.Subscribe(func(orderPlaced) { called = append(called, "loyalty") })
	delivered, errs := s.Notify(orderPlaced{"A1", 12_000})
	if !reflect.DeepEqual(called, []string{"email", "analytics", "loyalty"}) {
		t.Fatalf("called %v", called)
	}
	if delivered != 2 || len(errs) != 1 {
		t.Fatalf("delivered %d, errs %v", delivered, errs)
	}
}

func TestForgottenUnsubscribeKeepsEverySubscriber(t *testing.T) {
	var forgot, cleaned Subject[orderPlaced]
	for i := 0; i < 1_000; i++ {
		forgot.Subscribe(func(orderPlaced) {})
		stop := cleaned.Subscribe(func(orderPlaced) {})
		stop()
	}
	if forgot.Len() != 1_000 || cleaned.Len() != 0 {
		t.Fatalf("forgot %d, cleaned %d", forgot.Len(), cleaned.Len())
	}
}

func TestConcurrentSubscribeAndNotify(t *testing.T) {
	var s Subject[orderPlaced]
	var mu sync.Mutex
	got := 0
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			stop := s.Subscribe(func(orderPlaced) {
				mu.Lock()
				got++
				mu.Unlock()
			})
			s.Notify(orderPlaced{"A1", 1})
			stop()
		}()
	}
	wg.Wait()
	if s.Len() != 0 {
		t.Fatalf("len %d after every goroutine unsubscribed", s.Len())
	}
	// Each goroutine's Notify reaches at least its own subscriber.
	if got < 50 {
		t.Fatalf("got %d deliveries, want at least 50", got)
	}
}
