// Package slidingwindow counts Limit requests per Window for each client key, in one process.
//
// Log keeps a timestamp per passed request and lets a request through while fewer than Limit
// lie in the last Window: exact, but it holds up to Limit timestamps per key. Counter is
// Cloudflare's sliding window counter: two numbers per key, the previous fixed window's count
// weighted by how much of it still overlaps the last Window, plus the current window's count. It
// assumes the previous window's requests came evenly.
//
// A request passes when the count, the request included, stays within Limit, and only passed
// requests are counted; that rule is this code's choice. With several replicas, keep the count
// in a shared store and update it atomically (see sliding_window_log.lua for Redis).
package slidingwindow

import (
	"sync"
	"time"
)

// Limiter decides one request. When it refuses, retryAfter says how long until one would pass.
type Limiter interface {
	Allow(now time.Time) (ok bool, retryAfter time.Duration)
}

// Log is a sliding window log for one key.
type Log struct {
	Limit  int
	Window time.Duration
	times  []time.Time // passed requests, oldest first
}

// Count is the number of passed requests in (now-Window, now].
func (l *Log) Count(now time.Time) int {
	edge := now.Add(-l.Window)
	drop := 0
	for drop < len(l.times) && !l.times[drop].After(edge) {
		drop++
	}
	l.times = l.times[drop:]
	return len(l.times)
}

func (l *Log) Allow(now time.Time) (bool, time.Duration) {
	if n := l.Count(now); n+1 > l.Limit {
		// Room opens when the entry that has to leave falls out of the window.
		leaving := l.times[n-l.Limit]
		return false, leaving.Add(l.Window).Sub(now)
	}
	l.times = append(l.times, now)
	return true, 0
}

// Counter is a sliding window counter for one key.
type Counter struct {
	Limit           int
	Window          time.Duration
	start           time.Time // start of the current fixed window
	previous, count int
}

func (c *Counter) roll(now time.Time) {
	start := now.Truncate(c.Window)
	if start.Equal(c.start) {
		return
	}
	if start.Sub(c.start) == c.Window {
		c.previous = c.count
	} else {
		c.previous = 0
	}
	c.count = 0
	c.start = start
}

// Estimate is previous x (share of the previous window still inside the last Window) + current.
func (c *Counter) Estimate(now time.Time) float64 {
	c.roll(now)
	weight := 1 - float64(now.Sub(c.start))/float64(c.Window)
	return float64(c.previous)*weight + float64(c.count)
}

func (c *Counter) Allow(now time.Time) (bool, time.Duration) {
	if c.Estimate(now)+1 <= float64(c.Limit) {
		c.count++
		return true, 0
	}
	// The estimate falls as the previous window's weight shrinks: solve
	// weight x older + newer + 1 <= Limit, in this window if it has room, else in the next.
	older, newer, start := c.previous, c.count, c.start
	if c.count+1 > c.Limit {
		older, newer, start = c.count, 0, c.start.Add(c.Window)
	}
	share := 1 - float64(c.Limit-1-newer)/float64(older)
	freeAt := start.Add(time.Duration(share * float64(c.Window)))
	return false, max(time.Millisecond, freeAt.Sub(now))
}

// Keyed keeps one limiter per client key. Evict idle keys in real code.
type Keyed struct {
	mu       sync.Mutex
	limiters map[string]Limiter
	create   func() Limiter
}

func NewKeyed(create func() Limiter) *Keyed {
	return &Keyed{limiters: map[string]Limiter{}, create: create}
}

func (k *Keyed) Allow(key string, now time.Time) (bool, time.Duration) {
	k.mu.Lock()
	defer k.mu.Unlock()
	l, ok := k.limiters[key]
	if !ok {
		l = k.create()
		k.limiters[key] = l
	}
	return l.Allow(now)
}
