// Package decorator wraps an http.RoundTripper in decorators. Each decorator is itself an
// http.RoundTripper: it holds the next one, adds one responsibility before or after forwarding,
// and can be stacked in any order and any number.
package decorator

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"sync/atomic"
	"time"
)

// Middleware wraps a RoundTripper in one decorator.
type Middleware func(http.RoundTripper) http.RoundTripper

// Chain wraps base in mws. The first middleware is the outermost layer: it sees the request
// first and the response last.
func Chain(base http.RoundTripper, mws ...Middleware) http.RoundTripper {
	for i := len(mws) - 1; i >= 0; i-- {
		base = mws[i](base)
	}
	return base
}

type logging struct {
	next http.RoundTripper
	w    io.Writer
}

// Logging writes the method, URL and headers of every request it forwards.
func Logging(w io.Writer) Middleware {
	return func(next http.RoundTripper) http.RoundTripper { return &logging{next: next, w: w} }
}

func (l *logging) RoundTrip(req *http.Request) (*http.Response, error) {
	fmt.Fprintf(l.w, "%s %s %v\n", req.Method, req.URL, req.Header)
	return l.next.RoundTrip(req)
}

type auth struct {
	next  http.RoundTripper
	token string
}

// Auth adds a bearer token. RoundTrip must not modify the caller's request, so it clones it.
func Auth(token string) Middleware {
	return func(next http.RoundTripper) http.RoundTripper { return &auth{next: next, token: token} }
}

func (a *auth) RoundTrip(req *http.Request) (*http.Response, error) {
	r := req.Clone(req.Context())
	r.Header.Set("Authorization", "Bearer "+a.token)
	return a.next.RoundTrip(r)
}

type retry struct {
	next     http.RoundTripper
	attempts int
	backoff  time.Duration
}

// Retry repeats a request that failed or got a 5xx, up to attempts in all. It only retries
// requests whose body can be replayed (no body, or GetBody set).
func Retry(attempts int, backoff time.Duration) Middleware {
	return func(next http.RoundTripper) http.RoundTripper {
		return &retry{next: next, attempts: attempts, backoff: backoff}
	}
}

func (r *retry) RoundTrip(req *http.Request) (*http.Response, error) {
	replayable := req.Body == nil || req.Body == http.NoBody || req.GetBody != nil
	for attempt := 1; ; attempt++ {
		try := req
		if attempt > 1 && req.GetBody != nil {
			body, err := req.GetBody()
			if err != nil {
				return nil, err
			}
			try = req.Clone(req.Context())
			try.Body = body
		}
		resp, err := r.next.RoundTrip(try)
		if (err == nil && resp.StatusCode < 500) || attempt >= r.attempts || !replayable {
			return resp, err
		}
		if resp != nil {
			_, _ = io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
		}
		if err := wait(req.Context(), r.backoff); err != nil {
			return nil, err
		}
	}
}

// wait sleeps for d, or returns the context's error if it ends first.
func wait(ctx context.Context, d time.Duration) error {
	if err := ctx.Err(); err != nil || d <= 0 {
		return err
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

type timeout struct {
	next http.RoundTripper
	d    time.Duration
}

// Timeout bounds each request that passes through this layer by d. The deadline stays in
// force until the response body is closed.
func Timeout(d time.Duration) Middleware {
	return func(next http.RoundTripper) http.RoundTripper { return &timeout{next: next, d: d} }
}

func (t *timeout) RoundTrip(req *http.Request) (*http.Response, error) {
	ctx, cancel := context.WithTimeout(req.Context(), t.d)
	resp, err := t.next.RoundTrip(req.WithContext(ctx))
	if err != nil {
		cancel()
		return nil, err
	}
	resp.Body = &cancelOnClose{ReadCloser: resp.Body, cancel: cancel}
	return resp, nil
}

type cancelOnClose struct {
	io.ReadCloser
	cancel context.CancelFunc
}

func (c *cancelOnClose) Close() error {
	err := c.ReadCloser.Close()
	c.cancel()
	return err
}

type metrics struct {
	next     http.RoundTripper
	requests *atomic.Int64
}

// Metrics counts the requests that reach this layer.
func Metrics(requests *atomic.Int64) Middleware {
	return func(next http.RoundTripper) http.RoundTripper {
		return &metrics{next: next, requests: requests}
	}
}

func (m *metrics) RoundTrip(req *http.Request) (*http.Response, error) {
	m.requests.Add(1)
	return m.next.RoundTrip(req)
}
