// Package writebehind acknowledges a write once the cache has it and writes the database
// later, the way WriteBehindBuffer in writeBehind.ts does for the recorded runs on this page.
// Writes to the same key between flushes are coalesced: only the highest version is written.
// Flush writes every pending key in one batch (write_behind.sql) and puts the batch back when
// it fails, unless a newer write for the key came in meanwhile.
//
// The pending map lives in this process: a process that dies before Flush loses every
// acknowledged write still in it. Keep the queue in a durable store (a Redis stream written in
// the same transaction as the cache, read by a consumer group) when that loss is not allowed.
package writebehind

import (
	"context"
	"sync"
	"time"
)

// Row is one key's latest write. Version must grow per key across restarts.
type Row struct {
	Key     string
	Value   string
	Version int64
}

// Store writes a batch in one statement and transaction, keeping the higher version.
type Store interface {
	UpsertMany(ctx context.Context, rows []Row) error
}

// Cache holds the value the write is acknowledged on.
type Cache interface {
	Set(ctx context.Context, key, value string) error
}

// Buffer is a coalescing write-behind queue in memory.
type Buffer struct {
	Store    Store
	Cache    Cache
	MaxBatch int

	mu      sync.Mutex
	pending map[string]Row
	order   []string
}

// Write sets the cache and queues the row; it returns once the cache has the value.
func (b *Buffer) Write(ctx context.Context, row Row) error {
	if err := b.Cache.Set(ctx, row.Key, row.Value); err != nil {
		return err
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.queue(row)
	return nil
}

// queue keeps the higher version of the key; callers hold mu.
func (b *Buffer) queue(row Row) {
	if b.pending == nil {
		b.pending = map[string]Row{}
	}
	seen, ok := b.pending[row.Key]
	if !ok {
		b.order = append(b.order, row.Key)
	}
	if !ok || seen.Version < row.Version {
		b.pending[row.Key] = row
	}
}

// Pending is the number of keys waiting for the database.
func (b *Buffer) Pending() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	return len(b.pending)
}

// Flush writes up to MaxBatch keys (all when MaxBatch is 0) and returns how many it wrote.
func (b *Buffer) Flush(ctx context.Context) (int, error) {
	b.mu.Lock()
	n := len(b.order)
	if b.MaxBatch > 0 && n > b.MaxBatch {
		n = b.MaxBatch
	}
	batch := make([]Row, 0, n)
	for _, key := range b.order[:n] {
		batch = append(batch, b.pending[key])
		delete(b.pending, key)
	}
	b.order = append([]string(nil), b.order[n:]...)
	b.mu.Unlock()
	if len(batch) == 0 {
		return 0, nil
	}
	if err := b.Store.UpsertMany(ctx, batch); err != nil {
		b.mu.Lock()
		for _, row := range batch {
			b.queue(row)
		}
		b.mu.Unlock()
		return 0, err
	}
	return len(batch), nil
}

// Run flushes every interval until ctx ends, then flushes once more.
func (b *Buffer) Run(ctx context.Context, interval time.Duration, onError func(error)) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			if _, err := b.Flush(context.WithoutCancel(ctx)); err != nil && onError != nil {
				onError(err)
			}
			return
		case <-ticker.C:
			if _, err := b.Flush(ctx); err != nil && onError != nil {
				onError(err)
			}
		}
	}
}
