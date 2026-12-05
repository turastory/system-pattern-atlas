// Package activeactive puts two or more active sides behind one reverse proxy: requests go round
// robin, a side that fails a request is skipped for FailTimeout, and the failed request is retried
// on the next side. It is the same rule as nginx's max_fails=1 fail_timeout=... with
// proxy_next_upstream error (see nginx.conf next to this file).
//
// Every side must be able to carry the whole load when the others are skipped; keep each one
// under (N-1)/N of its capacity.
package activeactive

import (
	"bytes"
	"errors"
	"io"
	"net/http"
	"net/http/httputil"
	"net/url"
	"sync"
	"time"
)

// Side is one active backend.
type Side struct {
	URL       *url.URL
	downUntil time.Time
}

// Balancer is an http.Handler that spreads requests over Sides.
type Balancer struct {
	Sides       []*Side
	FailTimeout time.Duration
	Transport   http.RoundTripper
	Now         func() time.Time

	mu   sync.Mutex
	next int
}

// ErrNoLiveSide is returned when every side is skipped.
var ErrNoLiveSide = errors.New("activeactive: no live side")

// pick returns the live sides in round-robin order, starting after the last pick.
func (b *Balancer) pick() []*Side {
	b.mu.Lock()
	defer b.mu.Unlock()
	now := b.Now()
	var live []*Side
	for i := range b.Sides {
		side := b.Sides[(b.next+i)%len(b.Sides)]
		if now.After(side.downUntil) {
			live = append(live, side)
		}
	}
	b.next = (b.next + 1) % len(b.Sides)
	return live
}

func (b *Balancer) markDown(side *Side) {
	b.mu.Lock()
	defer b.mu.Unlock()
	side.downUntil = b.Now().Add(b.FailTimeout)
}

// ServeHTTP tries the live sides in order until one answers.
func (b *Balancer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	for _, side := range b.pick() {
		failed := false
		proxy := &httputil.ReverseProxy{
			Rewrite:   func(pr *httputil.ProxyRequest) { pr.SetURL(side.URL) },
			Transport: b.Transport,
			ErrorHandler: func(http.ResponseWriter, *http.Request, error) {
				failed = true
			},
		}
		attempt := r.Clone(r.Context())
		attempt.Body = io.NopCloser(bytes.NewReader(body))
		proxy.ServeHTTP(w, attempt)
		if !failed {
			return
		}
		b.markDown(side)
	}
	http.Error(w, ErrNoLiveSide.Error(), http.StatusBadGateway)
}
