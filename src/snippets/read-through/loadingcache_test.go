package readthrough

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"
)

// The recorded coalesce run: 50 concurrent Gets of one cold key load once.
func TestConcurrentMissesLoadOnce(t *testing.T) {
	gate := make(chan struct{})
	var mu sync.Mutex
	queries := 0
	c := New(func(context.Context, string) (string, error) {
		<-gate
		mu.Lock()
		queries++
		mu.Unlock()
		return "price=1007", nil
	}, time.Minute)
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if v, err := c.Get(context.Background(), "product:7"); err != nil || v != "price=1007" {
				t.Errorf("get: %q %v", v, err)
			}
		}()
	}
	time.Sleep(20 * time.Millisecond)
	close(gate)
	wg.Wait()
	if queries != 1 || c.Loads() != 1 {
		t.Fatalf("queries = %d, loads = %d, want 1", queries, c.Loads())
	}
}

func TestExpiredEntryLoadsAgain(t *testing.T) {
	now := time.Unix(0, 0)
	price := "1007"
	c := New(func(context.Context, string) (string, error) { return price, nil }, 2*time.Second)
	c.now = func() time.Time { return now }
	ctx := context.Background()
	if v, _ := c.Get(ctx, "product:7"); v != "1007" {
		t.Fatalf("first get %q", v)
	}
	price = "1107" // changed in the database, not through the cache
	now = now.Add(1900 * time.Millisecond)
	if v, _ := c.Get(ctx, "product:7"); v != "1007" {
		t.Fatalf("before expiry %q, want the cached 1007", v)
	}
	now = now.Add(200 * time.Millisecond)
	if v, _ := c.Get(ctx, "product:7"); v != "1107" {
		t.Fatalf("after expiry %q, want 1107", v)
	}
	if c.Loads() != 2 {
		t.Fatalf("loads = %d, want 2", c.Loads())
	}
}

func TestFailedLoadStoresNothing(t *testing.T) {
	fail := true
	c := New(func(context.Context, string) (string, error) {
		if fail {
			return "", errors.New("database down")
		}
		return "1007", nil
	}, time.Minute)
	ctx := context.Background()
	if _, err := c.Get(ctx, "product:7"); err == nil {
		t.Fatal("want the loader's error")
	}
	fail = false
	if v, err := c.Get(ctx, "product:7"); err != nil || v != "1007" {
		t.Fatalf("after recovery: %q %v", v, err)
	}
}
