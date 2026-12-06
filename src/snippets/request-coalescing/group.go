// Package requestcoalescing merges concurrent calls for the same key into one call, the way
// golang.org/x/sync/singleflight does: the first caller runs fn, and callers that arrive while it
// is in flight wait for it and receive the same value and the same error. Nothing is cached; the
// first call after it returns runs fn again.
//
// Two additions over singleflight.Do, both used in the recorded runs on this page:
//   - A caller stops waiting when its own context ends (singleflight's DoChan with a select).
//     The shared call keeps running for the others.
//   - MaxAge: a call older than this takes no new callers, and the next caller starts a fresh
//     one (singleflight's Forget; nginx's proxy_cache_lock_age plays the same part).
package requestcoalescing

import (
	"context"
	"fmt"
	"sync"
	"time"
)

// Group coalesces calls by key. The zero value is ready to use.
type Group[V any] struct {
	// MaxAge stops a slow call from collecting callers forever. 0 means no limit.
	MaxAge time.Duration
	// Now is the clock; nil means time.Now.
	Now func() time.Time

	mu    sync.Mutex
	calls map[string]*call[V]
}

type call[V any] struct {
	done    chan struct{}
	started time.Time
	val     V
	err     error
}

func (g *Group[V]) now() time.Time {
	if g.Now != nil {
		return g.Now()
	}
	return time.Now()
}

// Do returns fn's result for key. joined reports whether this caller waited on a call another
// caller started. fn runs with a context that is not cancelled when the starting caller leaves,
// because other callers may still be waiting for it.
func (g *Group[V]) Do(ctx context.Context, key string, fn func(context.Context) (V, error)) (v V, joined bool, err error) {
	g.mu.Lock()
	if g.calls == nil {
		g.calls = make(map[string]*call[V])
	}
	c, ok := g.calls[key]
	joined = ok && (g.MaxAge == 0 || g.now().Sub(c.started) < g.MaxAge)
	if !joined {
		c = &call[V]{done: make(chan struct{}), started: g.now()}
		g.calls[key] = c
		go g.run(context.WithoutCancel(ctx), key, c, fn)
	}
	g.mu.Unlock()

	select {
	case <-c.done:
		return c.val, joined, c.err
	case <-ctx.Done():
		var zero V
		return zero, joined, ctx.Err()
	}
}

func (g *Group[V]) run(ctx context.Context, key string, c *call[V], fn func(context.Context) (V, error)) {
	defer func() {
		if r := recover(); r != nil {
			c.err = fmt.Errorf("requestcoalescing: fn panicked: %v", r)
		}
		g.mu.Lock()
		// A call past MaxAge may have been replaced; only remove our own entry.
		if g.calls[key] == c {
			delete(g.calls, key)
		}
		g.mu.Unlock()
		close(c.done)
	}()
	c.val, c.err = fn(ctx)
}
