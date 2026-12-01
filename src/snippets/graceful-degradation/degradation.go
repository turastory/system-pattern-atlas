// Package degradation builds a page from several dependencies and keeps the core of it working
// when an optional dependency fails or slows down.
//
//   - An essential part has no fallback: when it fails or times out, ComposePage returns
//     ErrPageFailed and cancels the calls still running.
//   - An optional part gets a short timeout. When its call fails it falls back, in order, to the
//     last good copy (UseStale), a static default (Static), or nothing (the part is omitted).
//   - A kill switch turns an optional part off: no call is made and the fallback is used at once.
//
// The same rules as the TypeScript example and nginx.conf in this folder.
package degradation

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"
)

type Criticality int

const (
	Essential Criticality = iota
	Optional
)

type Source string

const (
	Fresh   Source = "fresh"
	Cached  Source = "cached"
	Stale   Source = "stale"
	Static  Source = "static"
	Omitted Source = "omitted"
)

// Part is one dependency of the page.
type Part struct {
	Name        string
	Criticality Criticality
	Timeout     time.Duration // nginx proxy_read_timeout
	CacheValid  time.Duration // nginx proxy_cache_valid; 0 means no cache
	UseStale    bool          // nginx proxy_cache_use_stale error timeout
	Static      any           // nginx error_page = @fallback; nil means none
	// Fetch must return when ctx ends, as an http.Request made with ctx does.
	Fetch func(ctx context.Context) (any, error)
}

type Result struct {
	Source Source
	Value  any
}

// ErrPageFailed wraps the error of the essential part that failed.
var ErrPageFailed = errors.New("degradation: essential part failed")

type entry struct {
	value    any
	storedAt time.Time
}

// Cache keeps the last good answer per part. Share one across requests.
type Cache struct {
	mu      sync.Mutex
	entries map[string]entry
}

func NewCache() *Cache { return &Cache{entries: map[string]entry{}} }

func (c *Cache) get(name string) (entry, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.entries[name]
	return e, ok
}

func (c *Cache) set(name string, value any, now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.entries[name] = entry{value: value, storedAt: now}
}

// Page is a built page. Degraded is true when any part fell back.
type Page struct {
	Parts    map[string]Result
	Degraded bool
}

// ComposePage calls every part at once. killSwitch holds the names of parts that are turned off.
func ComposePage(ctx context.Context, parts []Part, cache *Cache, killSwitch map[string]bool) (Page, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	type done struct {
		name   string
		result Result
		err    error
	}
	results := make(chan done, len(parts))
	for _, p := range parts {
		go func() {
			r, err := resolve(ctx, p, cache, killSwitch[p.Name])
			results <- done{p.Name, r, err}
		}()
	}

	page := Page{Parts: make(map[string]Result, len(parts))}
	for range parts {
		d := <-results
		if d.err != nil {
			return Page{}, d.err // the deferred cancel stops the other calls
		}
		page.Parts[d.name] = d.result
		if d.result.Source != Fresh && d.result.Source != Cached {
			page.Degraded = true
		}
	}
	return page, nil
}

func resolve(ctx context.Context, p Part, cache *Cache, off bool) (Result, error) {
	cached, hasCopy := cache.get(p.Name)
	if hasCopy && time.Since(cached.storedAt) < p.CacheValid {
		return Result{Cached, cached.value}, nil
	}
	err := errors.New("kill switch on")
	if !off {
		callCtx, cancel := context.WithTimeout(ctx, p.Timeout)
		var value any
		value, err = p.Fetch(callCtx)
		cancel()
		if err == nil {
			if p.CacheValid > 0 {
				cache.set(p.Name, value, time.Now())
			}
			return Result{Fresh, value}, nil
		}
	}
	switch {
	case p.Criticality == Essential:
		return Result{}, fmt.Errorf("%w: %s: %w", ErrPageFailed, p.Name, err)
	case p.UseStale && hasCopy:
		return Result{Stale, cached.value}, nil
	case p.Static != nil:
		return Result{Static, p.Static}, nil
	default:
		return Result{Source: Omitted}, nil
	}
}
