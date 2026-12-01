package bulkhead

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func get(ctx context.Context, client *http.Client, url string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	return resp.Body.Close()
}

// One slow dependency fills its own bulkhead; calls to the other dependency still run.
func TestSlowDependencyFillsOnlyItsOwnBulkhead(t *testing.T) {
	release := make(chan struct{})
	slow := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-release:
		case <-r.Context().Done():
		}
	}))
	defer slow.Close()
	defer close(release)
	fast := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	defer fast.Close()

	client := &http.Client{Timeout: 2 * time.Second}
	inventory := New("inventory", Config{MaxConcurrentCalls: 3})
	pricing := New("pricing", Config{MaxConcurrentCalls: 3})

	var wg sync.WaitGroup
	for range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = inventory.Execute(context.Background(), func(ctx context.Context) error {
				return get(ctx, client, slow.URL)
			})
		}()
	}
	deadline := time.Now().Add(time.Second)
	for inventory.Available() > 0 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if inventory.Available() != 0 {
		t.Fatal("slow calls did not fill the inventory bulkhead")
	}

	err := inventory.Execute(context.Background(), func(ctx context.Context) error {
		return get(ctx, client, slow.URL)
	})
	if !errors.Is(err, ErrBulkheadFull) {
		t.Fatalf("4th inventory call: err = %v, want ErrBulkheadFull", err)
	}
	for range 5 {
		if err := pricing.Execute(context.Background(), func(ctx context.Context) error {
			return get(ctx, client, fast.URL)
		}); err != nil {
			t.Fatalf("pricing call failed while inventory was full: %v", err)
		}
	}
	release <- struct{}{}
	release <- struct{}{}
	release <- struct{}{}
	wg.Wait()
	if inventory.Available() != 3 {
		t.Fatalf("available = %d after the slow calls ended, want 3", inventory.Available())
	}
}

func TestWaitsUpToMaxWaitDuration(t *testing.T) {
	b := New("inventory", Config{MaxConcurrentCalls: 1, MaxWaitDuration: 50 * time.Millisecond})
	hold := make(chan struct{})
	started := make(chan struct{})
	go func() {
		_ = b.Execute(context.Background(), func(context.Context) error {
			close(started)
			<-hold
			return nil
		})
	}()
	<-started

	start := time.Now()
	err := b.Execute(context.Background(), func(context.Context) error { return nil })
	if !errors.Is(err, ErrBulkheadFull) {
		t.Fatalf("err = %v, want ErrBulkheadFull", err)
	}
	if waited := time.Since(start); waited < 50*time.Millisecond {
		t.Fatalf("gave up after %v, want at least 50ms", waited)
	}

	go func() {
		time.Sleep(10 * time.Millisecond)
		close(hold)
	}()
	if err := b.Execute(context.Background(), func(context.Context) error { return nil }); err != nil {
		t.Fatalf("a slot freed within MaxWaitDuration, but err = %v", err)
	}
}

func TestContextEndsTheWait(t *testing.T) {
	b := New("inventory", Config{MaxConcurrentCalls: 1, MaxWaitDuration: time.Second})
	hold := make(chan struct{})
	defer close(hold)
	started := make(chan struct{})
	go func() {
		_ = b.Execute(context.Background(), func(context.Context) error {
			close(started)
			<-hold
			return nil
		})
	}()
	<-started
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	if err := b.Execute(ctx, func(context.Context) error { return nil }); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want context.DeadlineExceeded", err)
	}
}
