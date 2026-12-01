// Package stampede is a read-through cache that keeps a hot key from sending a crowd of misses
// to the origin.
//
//   - Lock: one goroutine loads a missing or expired key; the others wait for its result. This is
//     the duplicate suppression of golang.org/x/sync/singleflight's Group.Do, written by hand so
//     the load can outlive a caller's context. Unlike singleflight it has no Forget and no shared
//     flag, and a panic in load is not recovered and stops the program (singleflight re-panics
//     in every waiting caller).
//   - ServeStale: an expired value is served while one goroutine updates it in the background.
//   - Beta: XFetch, probabilistic early recomputation (Vattani et al., VLDB 2015). 0 is off.
package stampede

import (
	"context"
	"math"
	"math/rand/v2"
	"sync"
	"time"
)

// Policy picks the defenses.
type Policy struct {
	Lock       bool
	ServeStale bool
	Beta       float64
}

type entry[V any] struct {
	value     V
	expiresAt time.Time
	delta     time.Duration // how long the last recomputation took
}

type call[V any] struct {
	done  chan struct{}
	value V
	err   error
}

// Cache holds values for a TTL. Use New.
type Cache[V any] struct {
	policy Policy
	ttl    time.Duration
	now    func() time.Time
	random func() float64

	mu      sync.Mutex
	entries map[string]entry[V]
	loads   map[string]*call[V]
}

// New returns an empty cache.
func New[V any](policy Policy, ttl time.Duration) *Cache[V] {
	return &Cache[V]{
		policy: policy, ttl: ttl, now: time.Now, random: rand.Float64,
		entries: map[string]entry[V]{}, loads: map[string]*call[V]{},
	}
}

// RecomputeEarly is the XFetch rule: now - delta*beta*ln(u) >= expiry, u uniform in (0, 1].
func RecomputeEarly(now, expiresAt time.Time, delta time.Duration, beta, random float64) bool {
	if beta <= 0 {
		return false
	}
	gap := time.Duration(-float64(delta) * beta * math.Log(1-random))
	return !now.Add(gap).Before(expiresAt)
}

// Get returns the value for key, calling load when the policy says this caller should.
func (c *Cache[V]) Get(ctx context.Context, key string, load func(context.Context) (V, error)) (V, error) {
	c.mu.Lock()
	e, cached := c.entries[key]
	running, loading := c.loads[key]
	now := c.now()
	switch {
	case cached && now.Before(e.expiresAt):
		early := !(loading && c.policy.Lock) &&
			RecomputeEarly(now, e.expiresAt, e.delta, c.policy.Beta, c.random())
		if !early {
			c.mu.Unlock()
			return e.value, nil
		}
	case cached && c.policy.ServeStale:
		if !loading {
			c.start(key, load) // background update; the request does not wait for it
		}
		c.mu.Unlock()
		return e.value, nil
	case loading && c.policy.Lock:
		c.mu.Unlock()
		return wait(ctx, running)
	}
	started := c.start(key, load)
	c.mu.Unlock()
	return wait(ctx, started)
}

// start runs load in its own goroutine and records it as the key's current load.
// The caller holds c.mu.
func (c *Cache[V]) start(key string, load func(context.Context) (V, error)) *call[V] {
	cl := &call[V]{done: make(chan struct{})}
	c.loads[key] = cl
	go func() {
		began := c.now()
		// The load outlives the request that started it, so waiters still get the value.
		cl.value, cl.err = load(context.Background())
		c.mu.Lock()
		if cl.err == nil {
			finished := c.now()
			c.entries[key] = entry[V]{value: cl.value, expiresAt: finished.Add(c.ttl), delta: finished.Sub(began)}
		}
		if c.loads[key] == cl {
			delete(c.loads, key)
		}
		c.mu.Unlock()
		close(cl.done)
	}()
	return cl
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
