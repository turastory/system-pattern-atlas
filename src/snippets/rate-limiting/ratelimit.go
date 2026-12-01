// Package ratelimit limits each client's request rate in one process and answers 429 with
// Retry-After when a client goes over.
//
// TokenBucket follows Envoy local_ratelimit's bucket (v1.36): it starts full with MaxTokens and
// refills continuously at TokensPerFill per FillInterval. golang.org/x/time/rate.Limiter is the
// same algorithm (rate r, burst b) if you can take the dependency.
// SlidingWindow is Cloudflare's sliding window counter: the previous window's count weighted by
// how much of it is still in range, plus the current window's count. Admitting a request when the
// estimate including it stays within Limit, and counting only admitted requests, is this code's
// choice; Cloudflare's post doesn't state the rule.
//
// Limits here are per process. With N replicas behind a load balancer a client gets up to N
// times the limit; a shared store (Redis, Envoy's global rate limit service) gives one count.
package ratelimit

import (
	"math"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// Limiter decides one request. When it refuses, retryAfter says how long until one would pass.
type Limiter interface {
	Allow(now time.Time) (ok bool, retryAfter time.Duration)
}

type TokenBucketConfig struct {
	MaxTokens     float64       // max_tokens: capacity and initial tokens
	TokensPerFill float64       // tokens_per_fill (Envoy default 1)
	FillInterval  time.Duration // fill_interval (Envoy: at least 50ms)
}

type TokenBucket struct {
	cfg     TokenBucketConfig
	tokens  float64
	updated time.Time
}

func NewTokenBucket(cfg TokenBucketConfig, now time.Time) *TokenBucket {
	return &TokenBucket{cfg: cfg, tokens: cfg.MaxTokens, updated: now}
}

func (b *TokenBucket) rate() float64 { return b.cfg.TokensPerFill / b.cfg.FillInterval.Seconds() }

func (b *TokenBucket) Allow(now time.Time) (bool, time.Duration) {
	b.tokens = math.Min(b.cfg.MaxTokens, b.tokens+now.Sub(b.updated).Seconds()*b.rate())
	b.updated = now
	if b.tokens >= 1 {
		b.tokens--
		return true, 0
	}
	wait := (1 - b.tokens) / b.rate()
	return false, time.Duration(math.Ceil(wait * float64(time.Second)))
}

type SlidingWindow struct {
	Limit  float64
	Window time.Duration

	start             time.Time
	previous, current float64
}

func (w *SlidingWindow) Allow(now time.Time) (bool, time.Duration) {
	start := now.Truncate(w.Window)
	if !start.Equal(w.start) {
		if start.Sub(w.start) == w.Window {
			w.previous = w.current
		} else {
			w.previous = 0
		}
		w.current, w.start = 0, start
	}
	elapsed := float64(now.Sub(start)) / float64(w.Window)
	if w.previous*(1-elapsed)+w.current+1 <= w.Limit {
		w.current++
		return true, 0
	}
	// Solve older*(1-e) + newer + 1 <= Limit for e, in this window or the next.
	older, newer, from := w.previous, w.current, start
	if w.current+1 > w.Limit {
		older, newer, from = w.current, 0, start.Add(w.Window)
	}
	freeAt := from.Add(time.Duration(math.Ceil((1 - (w.Limit-1-newer)/older) * float64(w.Window))))
	return false, max(time.Millisecond, freeAt.Sub(now))
}

// PerClient keeps one Limiter per client key. Real code should evict idle keys.
type PerClient struct {
	mu       sync.Mutex
	limiters map[string]Limiter
	newFn    func(now time.Time) Limiter
	now      func() time.Time
}

func NewPerClient(newFn func(now time.Time) Limiter, now func() time.Time) *PerClient {
	return &PerClient{limiters: map[string]Limiter{}, newFn: newFn, now: now}
}

func (p *PerClient) Allow(key string) (bool, time.Duration) {
	p.mu.Lock()
	defer p.mu.Unlock()
	now := p.now()
	l, ok := p.limiters[key]
	if !ok {
		l = p.newFn(now)
		p.limiters[key] = l
	}
	return l.Allow(now)
}

// Middleware rejects a client over its limit with 429 and Retry-After in whole seconds.
// key picks the client, e.g. the API key header; don't trust X-Forwarded-For you didn't set.
func Middleware(p *PerClient, key func(*http.Request) string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ok, retryAfter := p.Allow(key(r))
		if !ok {
			seconds := max(1, int(math.Ceil(retryAfter.Seconds())))
			w.Header().Set("Retry-After", strconv.Itoa(seconds))
			http.Error(w, "too many requests", http.StatusTooManyRequests)
			return
		}
		next.ServeHTTP(w, r)
	})
}
