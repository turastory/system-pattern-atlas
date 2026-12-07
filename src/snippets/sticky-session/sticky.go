// Package stickysession pins each client to one backend with a cookie that names it, the way
// nginx `sticky cookie` and the AWS ALB duration-based cookie (AWSALB) do. The first request goes
// to the next backend in turn and the response sets the cookie. A cookie for a backend that has
// been removed counts as no cookie, so that client is pinned again somewhere else, and any session
// it had in the old backend's memory is gone.
package stickysession

import (
	"net/http"
	"slices"
	"sync"
)

// Sticky is an http.Handler in front of named backends.
type Sticky struct {
	Cookie string

	mu       sync.Mutex
	order    []string
	backends map[string]http.Handler
	next     int
}

func New(cookie string) *Sticky {
	return &Sticky{Cookie: cookie, backends: map[string]http.Handler{}}
}

// Add registers a backend under name; it takes new clients from now on.
func (s *Sticky) Add(name string, h http.Handler) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.backends[name]; !ok {
		s.order = append(s.order, name)
	}
	s.backends[name] = h
}

// Remove drops a backend. Clients pinned to it are pinned again on their next request.
func (s *Sticky) Remove(name string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.backends, name)
	s.order = slices.DeleteFunc(s.order, func(n string) bool { return n == name })
}

// pick returns the backend for r and, when the client is pinned anew, the cookie to set.
func (s *Sticky) pick(r *http.Request) (string, http.Handler, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if c, err := r.Cookie(s.Cookie); err == nil {
		if h, ok := s.backends[c.Value]; ok {
			return c.Value, h, false
		}
	}
	if len(s.order) == 0 {
		return "", nil, false
	}
	name := s.order[s.next%len(s.order)]
	s.next++
	return name, s.backends[name], true
}

func (s *Sticky) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	name, h, pinned := s.pick(r)
	if h == nil {
		http.Error(w, "no backend", http.StatusServiceUnavailable)
		return
	}
	if pinned {
		http.SetCookie(w, &http.Cookie{Name: s.Cookie, Value: name, Path: "/", HttpOnly: true})
	}
	h.ServeHTTP(w, r)
}
