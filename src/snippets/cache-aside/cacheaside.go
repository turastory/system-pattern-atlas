// Package cacheaside reads and writes through a cache the cache-aside way, as on this page:
// the application reads the cache, loads from the database on a miss and stores the value with
// a TTL; on a write it updates the database first and then deletes the cached key. With a
// lease (Facebook's memcached leases, NSDI 2013), only the reader holding the key's lease token
// may store what it loaded, and the delete on write drops the lease, so a reader that loaded
// before the write cannot put the old value back. Readers that find another reader's lease
// wait and read the cache again instead of going to the database.
//
// It talks to the cache through the Cache interface, so any Redis client fits (GET, SET PX,
// SET NX PX, DEL, and lease-set.lua for SetIfLease).
package cacheaside

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"time"
)

// Cache is the part of Redis that cache-aside needs.
type Cache interface {
	// Get returns the value and whether the key exists.
	Get(ctx context.Context, key string) (string, bool, error)
	// SetPX runs SET key value PX ttl.
	SetPX(ctx context.Context, key, value string, ttl time.Duration) error
	// SetNXPX runs SET key value NX PX ttl and reports whether Redis answered OK.
	SetNXPX(ctx context.Context, key, value string, ttl time.Duration) (bool, error)
	// Del deletes the keys.
	Del(ctx context.Context, keys ...string) error
	// SetIfLease runs lease-set.lua: store value with ttl only while leaseKey holds token,
	// then drop the lease. Reports whether it stored.
	SetIfLease(ctx context.Context, key, leaseKey, token, value string, ttl time.Duration) (bool, error)
}

// Load reads the value of key from the database.
type Load func(ctx context.Context, key string) (string, error)

// LeaseKey is the key holding the lease token of key.
func LeaseKey(key string) string { return "lease:" + key }

// Read returns the cached value, or loads it, stores it with ttl and returns it.
// hit reports whether the value came from the cache.
func Read(ctx context.Context, c Cache, key string, load Load, ttl time.Duration) (value string, hit bool, err error) {
	if v, ok, err := c.Get(ctx, key); err != nil || ok {
		return v, ok, err
	}
	v, err := load(ctx, key)
	if err != nil {
		return "", false, err
	}
	return v, false, c.SetPX(ctx, key, v, ttl)
}

// Write updates the database with write, then deletes the cached key and its lease.
// The order matters: deleting first lets a reader cache the old row before the update.
func Write(ctx context.Context, c Cache, key string, write func(ctx context.Context) error) error {
	if err := write(ctx); err != nil {
		return err
	}
	return c.Del(ctx, key, LeaseKey(key))
}

// LeaseOptions configures ReadWithLease.
type LeaseOptions struct {
	TTL        time.Duration
	Lease      time.Duration // how long a lease lasts if its holder never stores
	Retry      time.Duration // wait between cache reads while another reader holds the lease
	MaxRetries int           // cache reads before loading without a lease
}

// LeaseResult says how ReadWithLease got its value.
type LeaseResult struct {
	Value  string
	Hit    bool
	Waits  int  // cache reads that found another reader's lease
	Loaded bool // this reader loaded from the database
	Stored bool // lease-set.lua stored the loaded value
}

// ReadWithLease reads like Read, but only the reader holding the key's lease loads and stores.
func ReadWithLease(ctx context.Context, c Cache, key string, load Load, o LeaseOptions) (LeaseResult, error) {
	for waits := 0; ; waits++ {
		if v, ok, err := c.Get(ctx, key); err != nil || ok {
			return LeaseResult{Value: v, Hit: ok, Waits: waits}, err
		}
		token, err := randomToken()
		if err != nil {
			return LeaseResult{}, err
		}
		leased, err := c.SetNXPX(ctx, LeaseKey(key), token, o.Lease)
		if err != nil {
			return LeaseResult{}, err
		}
		if leased {
			// The previous holder may have stored the value and released its lease between
			// this reader's miss and its SET NX: check again before querying the database.
			if v, ok, err := c.Get(ctx, key); err != nil || ok {
				return LeaseResult{Value: v, Hit: ok, Waits: waits}, err
			}
		}
		if leased || waits >= o.MaxRetries {
			v, err := load(ctx, key)
			if err != nil {
				return LeaseResult{}, err
			}
			stored := false
			if leased {
				if stored, err = c.SetIfLease(ctx, key, LeaseKey(key), token, v, o.TTL); err != nil {
					return LeaseResult{}, err
				}
			}
			return LeaseResult{Value: v, Waits: waits, Loaded: true, Stored: stored}, nil
		}
		select {
		case <-ctx.Done():
			return LeaseResult{}, ctx.Err()
		case <-time.After(o.Retry):
		}
	}
}

func randomToken() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
