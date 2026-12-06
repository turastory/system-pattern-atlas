// Package stalewhilerevalidate is the origin side of stale-while-revalidate: a handler that
// tells caches how long a response stays fresh (max-age), how long it may then be served
// stale while the cache refreshes it in the background (stale-while-revalidate, RFC 5861),
// and how long a stale copy may stand in for an error (stale-if-error). The recorded runs on
// this page put this handler behind nginx (nginx.conf) with a slow Load.
package stalewhilerevalidate

import (
	"fmt"
	"net/http"
	"strings"
	"time"
)

// Policy is the Cache-Control the origin sends with a successful response.
type Policy struct {
	MaxAge               time.Duration
	StaleWhileRevalidate time.Duration // 0 leaves the directive out
	StaleIfError         time.Duration // 0 leaves the directive out
}

// CacheControl renders the policy, e.g. "max-age=2, stale-while-revalidate=4".
func (p Policy) CacheControl() string {
	parts := []string{fmt.Sprintf("max-age=%d", int(p.MaxAge.Seconds()))}
	if p.StaleWhileRevalidate > 0 {
		parts = append(parts, fmt.Sprintf("stale-while-revalidate=%d", int(p.StaleWhileRevalidate.Seconds())))
	}
	if p.StaleIfError > 0 {
		parts = append(parts, fmt.Sprintf("stale-if-error=%d", int(p.StaleIfError.Seconds())))
	}
	return strings.Join(parts, ", ")
}

// Handler serves what load returns with the policy's Cache-Control. A load error becomes a
// 500 with no-store, so no cache keeps the error in place of the last good copy.
func Handler(policy Policy, load func(r *http.Request) (string, error)) http.Handler {
	header := policy.CacheControl()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := load(r)
		if err != nil {
			w.Header().Set("Cache-Control", "no-store")
			http.Error(w, "origin error", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Cache-Control", header)
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte(body))
	})
}
