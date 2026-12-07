// Package apigateway is a small API gateway in Go: one entry point in front of several services.
//
// The handler does what the page's Envoy config does, in the same order: it checks the token
// (Verify stands in for JWT verification), takes a token from the caller's bucket, then routes
// by path prefix with httputil.ReverseProxy. The service receives the verified subject in
// X-User-Id; the client's own X-User-Id header is dropped. Aggregate answers one call by
// calling several services at once, the way a home screen needs orders and a profile.
package apigateway

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
	"sync"
	"time"
)

// Route sends paths starting with Prefix to Target.
type Route struct {
	Prefix string
	Target *url.URL
}

// Bucket is a token bucket: it starts with Max tokens and gets Refill tokens every Interval.
type Bucket struct {
	Max, Refill int
	Interval    time.Duration

	mu       sync.Mutex
	tokens   map[string]int
	filledAt map[string]time.Time
}

// Take reports whether key may send one more request at now.
func (b *Bucket) Take(key string, now time.Time) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.tokens == nil {
		b.tokens, b.filledAt = map[string]int{}, map[string]time.Time{}
	}
	tokens, seen := b.tokens[key]
	if !seen {
		tokens, b.filledAt[key] = b.Max, now
	}
	if fills := int(now.Sub(b.filledAt[key]) / b.Interval); fills > 0 {
		tokens = min(b.Max, tokens+fills*b.Refill)
		b.filledAt[key] = b.filledAt[key].Add(time.Duration(fills) * b.Interval)
	}
	if tokens < 1 {
		b.tokens[key] = 0
		return false
	}
	b.tokens[key] = tokens - 1
	return true
}

// Gateway is the single entry point.
type Gateway struct {
	Routes []Route
	// Verify returns the caller's subject for a bearer token, or false.
	Verify func(token string) (string, bool)
	// PerUser limits each verified subject; nil means no limit.
	PerUser *Bucket
	Now     func() time.Time
}

func (g *Gateway) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	sub := ""
	if ok {
		sub, ok = g.Verify(token)
	}
	if !ok {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	if g.PerUser != nil && !g.PerUser.Take(sub, g.Now()) {
		http.Error(w, "too many requests", http.StatusTooManyRequests)
		return
	}
	var best *Route
	for i := range g.Routes {
		route := &g.Routes[i]
		if strings.HasPrefix(r.URL.Path, route.Prefix) && (best == nil || len(route.Prefix) > len(best.Prefix)) {
			best = route
		}
	}
	if best == nil {
		http.NotFound(w, r)
		return
	}
	proxy := &httputil.ReverseProxy{Rewrite: func(pr *httputil.ProxyRequest) {
		pr.SetURL(best.Target)
		pr.Out.Header.Del("Authorization")
		pr.Out.Header.Set("X-User-Id", sub)
	}}
	proxy.ServeHTTP(w, r)
}

// Aggregate answers with one JSON object holding every part's answer, fetched in parallel. If
// one part fails or takes longer than timeout, the whole call fails with 502.
func Aggregate(client *http.Client, timeout time.Duration, parts map[string]func(id string) string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.URL.Path[strings.LastIndex(r.URL.Path, "/")+1:]
		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		var mu sync.Mutex
		var wg sync.WaitGroup
		out := map[string]json.RawMessage{}
		failed := false
		for name, urlOf := range parts {
			wg.Add(1)
			go func() {
				defer wg.Done()
				body, err := fetch(ctx, client, urlOf(id), r.Header.Get("X-User-Id"))
				mu.Lock()
				defer mu.Unlock()
				if err != nil {
					failed = true
					return
				}
				out[name] = body
			}()
		}
		wg.Wait()
		if failed {
			http.Error(w, "upstream failed", http.StatusBadGateway)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(out)
	})
}

func fetch(ctx context.Context, client *http.Client, target, user string) (json.RawMessage, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("X-User-Id", user)
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%s: status %d", target, res.StatusCode)
	}
	body, err := io.ReadAll(res.Body)
	return json.RawMessage(strings.TrimSpace(string(body))), err
}
