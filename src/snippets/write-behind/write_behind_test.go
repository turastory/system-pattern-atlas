package writebehind

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"
)

type memStore struct {
	rows      map[string]Row
	batches   int
	isFailing bool
}

func (s *memStore) UpsertMany(_ context.Context, rows []Row) error {
	if s.isFailing {
		return errors.New("db down")
	}
	s.batches++
	for _, row := range rows {
		if seen, ok := s.rows[row.Key]; !ok || seen.Version < row.Version {
			s.rows[row.Key] = row
		}
	}
	return nil
}

type memCache map[string]string

func (c memCache) Set(_ context.Context, key, value string) error {
	c[key] = value
	return nil
}

func TestCoalescesWritesIntoOneBatch(t *testing.T) {
	ctx := context.Background()
	store := &memStore{rows: map[string]Row{}}
	cache := memCache{}
	b := &Buffer{Store: store, Cache: cache}
	for i := int64(1); i <= 20; i++ {
		if err := b.Write(ctx, Row{Key: fmt.Sprintf("k%d", i%5), Value: fmt.Sprintf("v%d", i), Version: i}); err != nil {
			t.Fatal(err)
		}
	}
	if cache["k0"] != "v20" || len(store.rows) != 0 || b.Pending() != 5 {
		t.Fatalf("cache %v, store %v, pending %d", cache, store.rows, b.Pending())
	}
	if n, err := b.Flush(ctx); n != 5 || err != nil || store.batches != 1 || store.rows["k0"].Value != "v20" {
		t.Fatalf("flush %d %v, batches %d, rows %v", n, err, store.batches, store.rows)
	}
}

func TestRequeuesAFailedBatch(t *testing.T) {
	ctx := context.Background()
	store := &memStore{rows: map[string]Row{}, isFailing: true}
	b := &Buffer{Store: store, Cache: memCache{}}
	_ = b.Write(ctx, Row{Key: "a", Value: "1", Version: 1})
	if _, err := b.Flush(ctx); err == nil || b.Pending() != 1 {
		t.Fatalf("err %v, pending %d", err, b.Pending())
	}
	_ = b.Write(ctx, Row{Key: "a", Value: "2", Version: 2})
	store.isFailing = false
	if _, err := b.Flush(ctx); err != nil || store.rows["a"].Version != 2 {
		t.Fatalf("err %v, rows %v", err, store.rows)
	}
}

func TestMaxBatch(t *testing.T) {
	ctx := context.Background()
	b := &Buffer{Store: &memStore{rows: map[string]Row{}}, Cache: memCache{}, MaxBatch: 2}
	for i := int64(1); i <= 5; i++ {
		_ = b.Write(ctx, Row{Key: fmt.Sprintf("k%d", i), Value: "v", Version: i})
	}
	if n, _ := b.Flush(ctx); n != 2 || b.Pending() != 3 {
		t.Fatalf("flushed %d, pending %d", n, b.Pending())
	}
}

func TestRunFlushesOnStop(t *testing.T) {
	store := &memStore{rows: map[string]Row{}}
	b := &Buffer{Store: store, Cache: memCache{}}
	ctx, cancel := context.WithCancel(context.Background())
	_ = b.Write(ctx, Row{Key: "a", Value: "1", Version: 1})
	done := make(chan struct{})
	go func() {
		b.Run(ctx, time.Hour, nil)
		close(done)
	}()
	cancel()
	<-done
	if store.rows["a"].Value != "1" {
		t.Fatalf("rows %v", store.rows)
	}
}
