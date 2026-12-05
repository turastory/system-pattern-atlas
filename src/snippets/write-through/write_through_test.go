package writethrough

import (
	"context"
	"errors"
	"testing"
	"time"
)

type memStore struct {
	rows      map[string]string
	isFailing bool
}

func (s *memStore) Upsert(_ context.Context, key, value string) error {
	if s.isFailing {
		return errors.New("db down")
	}
	s.rows[key] = value
	return nil
}

func (s *memStore) Read(_ context.Context, key string) (string, bool, error) {
	value, ok := s.rows[key]
	return value, ok, nil
}

type memCache struct {
	values      map[string]string
	ttls        map[string]time.Duration
	isSetFailed bool
	isDelFailed bool
}

func (c *memCache) Set(_ context.Context, key, value string, ttl time.Duration) error {
	if c.isSetFailed {
		return errors.New("OOM command not allowed")
	}
	c.values[key] = value
	c.ttls[key] = ttl
	return nil
}

func (c *memCache) Get(_ context.Context, key string) (string, bool, error) {
	value, ok := c.values[key]
	return value, ok, nil
}

func (c *memCache) Del(_ context.Context, key string) error {
	if c.isDelFailed {
		return errors.New("timeout")
	}
	delete(c.values, key)
	return nil
}

func setup() (*memStore, *memCache) {
	return &memStore{rows: map[string]string{}},
		&memCache{values: map[string]string{}, ttls: map[string]time.Duration{}}
}

func TestWriteSetsDatabaseThenCache(t *testing.T) {
	store, cache := setup()
	w := Writer{Store: store, Cache: cache, TTL: time.Second}
	got, err := w.Write(context.Background(), "k1", "v1")
	if err != nil || got != Set || store.rows["k1"] != "v1" || cache.values["k1"] != "v1" || cache.ttls["k1"] != time.Second {
		t.Fatalf("got %v %v, store %v, cache %v", got, err, store.rows, cache.values)
	}
}

func TestDatabaseFailureLeavesCache(t *testing.T) {
	store, cache := setup()
	cache.values["k1"] = "v0"
	store.isFailing = true
	if _, err := (Writer{Store: store, Cache: cache}).Write(context.Background(), "k1", "v1"); err == nil {
		t.Fatal("want the database error")
	}
	if cache.values["k1"] != "v0" {
		t.Fatalf("cache changed: %v", cache.values)
	}
}

func TestCacheFailureDeletesOrKeeps(t *testing.T) {
	ctx := context.Background()
	store, cache := setup()
	cache.values["k1"] = "v0"
	cache.isSetFailed = true
	w := Writer{Store: store, Cache: cache}
	if got, _ := w.Write(ctx, "k1", "v1"); got != Deleted {
		t.Fatalf("got %v, want deleted", got)
	}
	if value, _ := w.Read(ctx, "k1"); value != "v1" {
		t.Fatalf("read %q, want the database value", value)
	}
	cache.values["k1"] = "v0"
	keep := Writer{Store: store, Cache: cache, IsStaleKeptOnCacheFailure: true}
	if got, _ := keep.Write(ctx, "k1", "v2"); got != Stale {
		t.Fatalf("got %v, want stale", got)
	}
	if value, _ := keep.Read(ctx, "k1"); value != "v0" {
		t.Fatalf("read %q, want the stale cached value", value)
	}
	cache.isDelFailed = true
	if got, _ := w.Write(ctx, "k1", "v3"); got != Stale {
		t.Fatalf("got %v, want stale when the delete fails", got)
	}
}

func TestReadMissing(t *testing.T) {
	store, cache := setup()
	if _, err := (Writer{Store: store, Cache: cache}).Read(context.Background(), "nope"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("got %v", err)
	}
}
