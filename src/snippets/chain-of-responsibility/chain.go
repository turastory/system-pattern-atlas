// Package chain passes each HTTP request along a list of handlers. Each handler answers the
// request or calls next to pass it on; the server calls the chain and never learns which handler
// answered. Adding a check is one more handler in New, and the order in New is the order the
// checks run.
package chain

import (
	"net"
	"net/http"
	"sync"
)

// Handler answers the request, or calls next to pass it to the following handler.
type Handler interface {
	Handle(w http.ResponseWriter, r *http.Request, next func())
}

// HandlerFunc lets a plain function be a Handler.
type HandlerFunc func(w http.ResponseWriter, r *http.Request, next func())

// Handle calls f.
func (f HandlerFunc) Handle(w http.ResponseWriter, r *http.Request, next func()) { f(w, r, next) }

// Chain links the handlers in order. A request that every handler passes on reaches the end with
// nothing written, and net/http then sends an empty 200, so end the chain with NotFound.
func Chain(handlers ...Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var at func(i int)
		at = func(i int) {
			if i < len(handlers) {
				handlers[i].Handle(w, r, func() { at(i + 1) })
			}
		}
		at(0)
	})
}

// Auth answers 401 unless the request carries the token.
func Auth(token string) Handler {
	return HandlerFunc(func(w http.ResponseWriter, r *http.Request, next func()) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		next()
	})
}

// RateLimit counts every request it sees against the client IP and answers 429 past limit. The
// counter never resets here; a real limiter refills over time (see the rate limiting entry).
func RateLimit(limit int) Handler {
	var mu sync.Mutex
	counted := map[string]int{}
	return HandlerFunc(func(w http.ResponseWriter, r *http.Request, next func()) {
		ip, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil {
			ip = r.RemoteAddr
		}
		mu.Lock()
		counted[ip]++
		over := counted[ip] > limit
		mu.Unlock()
		if over {
			http.Error(w, "too many requests", http.StatusTooManyRequests)
			return
		}
		next()
	})
}

// Route answers one path and passes every other request on.
func Route(path string, h http.Handler) Handler {
	return HandlerFunc(func(w http.ResponseWriter, r *http.Request, next func()) {
		if r.URL.Path != path {
			next()
			return
		}
		h.ServeHTTP(w, r)
	})
}

// NotFound ends the chain with a 404 for whatever reaches it.
func NotFound() Handler {
	return HandlerFunc(func(w http.ResponseWriter, r *http.Request, _ func()) { http.NotFound(w, r) })
}

// New assembles the chain. Auth runs before RateLimit, so requests without a token never count
// against the client's budget; swap them and they do.
func New(token string, limit int, orders http.Handler) http.Handler {
	return Chain(
		Auth(token),
		RateLimit(limit),
		Route("/orders", orders),
		NotFound(),
	)
}
