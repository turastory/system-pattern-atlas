// Package writethrough writes to a database and then to a cache in the same request, the way
// writeThrough.ts does for the recorded runs on this page. A failed database write returns
// before the cache is touched. A failed cache write after the commit deletes the key, so the
// next read goes to the database; if the delete fails too, only the TTL ends the stale value.
// Store and Cache are interfaces, so any PostgreSQL and Redis client fits (write_through.sql
// for the store, SET key value PX ttl, GET and DEL for the cache).
package writethrough

import (
	"context"
	"errors"
	"time"
)

// Store is the database.
type Store interface {
	Upsert(ctx context.Context, key, value string) error
	// Read returns ok false when the key has no row.
	Read(ctx context.Context, key string) (value string, ok bool, err error)
}

// Cache is the cache. A ttl of 0 means no expiry.
type Cache interface {
	Set(ctx context.Context, key, value string, ttl time.Duration) error
	// Get returns ok false on a miss.
	Get(ctx context.Context, key string) (value string, ok bool, err error)
	Del(ctx context.Context, key string) error
}

// Outcome is what the cache holds for the key after a write.
type Outcome string

const (
	// Set: the cache has the new value.
	Set Outcome = "set"
	// Deleted: the cache has nothing; the next read loads the database.
	Deleted Outcome = "deleted"
	// Stale: the cache still has the old value until its TTL ends.
	Stale Outcome = "stale"
)

// Writer writes through to the database and the cache.
type Writer struct {
	Store Store
	Cache Cache
	// TTL of every cached value; 0 keeps values until the next write.
	TTL time.Duration
	// IsStaleKeptOnCacheFailure leaves the old value in the cache instead of deleting the key.
	IsStaleKeptOnCacheFailure bool
}

// Write runs the database write first, then the cache write.
func (w Writer) Write(ctx context.Context, key, value string) (Outcome, error) {
	if err := w.Store.Upsert(ctx, key, value); err != nil {
		return "", err
	}
	if err := w.Cache.Set(ctx, key, value, w.TTL); err == nil {
		return Set, nil
	}
	if w.IsStaleKeptOnCacheFailure {
		return Stale, nil
	}
	if err := w.Cache.Del(ctx, key); err != nil {
		return Stale, nil
	}
	return Deleted, nil
}

// ErrNotFound means neither the cache nor the database has the key.
var ErrNotFound = errors.New("writethrough: not found")

// Read serves the cache, and on a miss the database, caching the value again with the TTL.
func (w Writer) Read(ctx context.Context, key string) (string, error) {
	if value, ok, err := w.Cache.Get(ctx, key); err == nil && ok {
		return value, nil
	}
	value, ok, err := w.Store.Read(ctx, key)
	if err != nil {
		return "", err
	}
	if !ok {
		return "", ErrNotFound
	}
	_ = w.Cache.Set(ctx, key, value, w.TTL)
	return value, nil
}
