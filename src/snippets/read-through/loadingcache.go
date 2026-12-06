// Package readthrough is an in-process read-through cache: callers only call Get, and the cache
// calls its Loader on a miss. While one load of a key is in flight, other Gets of that key wait
// for it and share its result (the duplicate suppression groupcache and Caffeine's LoadingCache
// do), so a burst of misses on one cold key reaches the database once. A failed load stores
// nothing and every waiter gets the error. Entries older than ExpireAfterWrite are misses again.
package readthrough

import (
	"context"
	"sync"
	"time"
)

// Loader reads the value of key from the source of truth.
type Loader[V any] func(ctx context.Context, key string) (V, error)

type entry[V any] struct {
	value   V
	written time.Time
}

type call[V any] struct {
	done  chan struct{}
	value V
	err   error
}

// Cache is a read-through cache in front of one Loader.
type Cache[V any] struct {
	load             Loader[V]
	expireAfterWrite time.Duration
	now              func() time.Time

	mu       sync.Mutex
	entries  map[string]entry[V]
	inFlight map[string]*call[V]
	loads    int
}

// New returns a cache that loads with load and keeps values for expireAfterWrite.
func New[V any](load Loader[V], expireAfterWrite time.Duration) *Cache[V] {
	return &Cache[V]{
		load:             load,
		expireAfterWrite: expireAfterWrite,
		now:              time.Now,
		entries:          map[string]entry[V]{},
		inFlight:         map[string]*call[V]{},
	}
}

// Get returns the cached value of key, or loads it. A concurrent Get of a key being loaded
// waits for that load (or for ctx) instead of starting another.
func (c *Cache[V]) Get(ctx context.Context, key string) (V, error) {
	c.mu.Lock()
	if e, ok := c.entries[key]; ok && c.now().Sub(e.written) < c.expireAfterWrite {
		c.mu.Unlock()
		return e.value, nil
	}
	if cl, ok := c.inFlight[key]; ok {
		c.mu.Unlock()
		return wait(ctx, cl)
	}
	cl := &call[V]{done: make(chan struct{})}
	c.inFlight[key] = cl
	c.loads++
	c.mu.Unlock()

	// The load runs on its own context so one caller giving up does not fail the others.
	go func() {
		v, err := c.load(context.WithoutCancel(ctx), key)
		c.mu.Lock()
		if err == nil {
			c.entries[key] = entry[V]{value: v, written: c.now()}
		}
		delete(c.inFlight, key)
		c.mu.Unlock()
		cl.value, cl.err = v, err
		close(cl.done)
	}()
	return wait(ctx, cl)
}

// Loads reports how many times the cache has called its Loader.
func (c *Cache[V]) Loads() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.loads
}

func wait[V any](ctx context.Context, cl *call[V]) (V, error) {
	select {
	case <-cl.done:
		return cl.value, cl.err
	case <-ctx.Done():
		var zero V
		return zero, ctx.Err()
	}
}
