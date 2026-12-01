// Package deadline propagates a request's time budget through an HTTP service that runs
// behind an Envoy sidecar, the way gRPC does it for you:
//   - The ingress Envoy tells the service how long the caller will wait in
//     x-envoy-expected-rq-timeout-ms. Middleware turns it into a context deadline
//     (context.WithDeadline) on the service's own clock.
//   - Handlers pass r.Context() to everything they call, so work stops when the deadline passes.
//   - Outgoing calls carry the time left, minus a reserve, in x-envoy-upstream-rq-timeout-ms.
//     The egress Envoy uses it as the route timeout and writes x-envoy-expected-rq-timeout-ms
//     for the next hop. With nothing left, the call is not made.
//
// The headers carry a relative time in milliseconds, not a timestamp, so clock skew between
// machines does not move the deadline. gRPC-Go does the same with grpc-timeout: a client call
// made with a context that has a deadline sends the time left, and the server's handler
// context gets that deadline.
package deadline

import (
	"context"
	"net/http"
	"strconv"
	"time"
)

const (
	// ExpectedTimeoutHeader is set by Envoy on the request it sends to the service.
	ExpectedTimeoutHeader = "x-envoy-expected-rq-timeout-ms"
	// UpstreamTimeoutHeader overrides the route timeout of the Envoy the request goes through.
	UpstreamTimeoutHeader = "x-envoy-upstream-rq-timeout-ms"
)

// Middleware gives each request a context deadline from ExpectedTimeoutHeader. Requests
// without the header, or with 0 (no timeout in Envoy, which sends 1 rather than 0 when the
// time is up), keep the context they came with.
func Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ms, err := strconv.ParseInt(r.Header.Get(ExpectedTimeoutHeader), 10, 64)
		if err != nil || ms <= 0 {
			next.ServeHTTP(w, r)
			return
		}
		ctx, cancel := context.WithDeadline(r.Context(), time.Now().Add(time.Duration(ms)*time.Millisecond))
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// NewRequest builds an outgoing request that carries the time left in ctx, minus reserve.
// It returns context.DeadlineExceeded instead of a request when nothing would be left.
func NewRequest(ctx context.Context, method, url string, reserve time.Duration) (*http.Request, error) {
	req, err := http.NewRequestWithContext(ctx, method, url, nil)
	if err != nil {
		return nil, err
	}
	deadline, ok := ctx.Deadline()
	if !ok {
		return req, nil
	}
	left := time.Until(deadline) - reserve
	if left <= 0 {
		return nil, context.DeadlineExceeded
	}
	// Round up so a sub-millisecond remainder is not sent as 0, which Envoy reads as no timeout.
	ms := (left + time.Millisecond - 1) / time.Millisecond
	req.Header.Set(UpstreamTimeoutHeader, strconv.FormatInt(int64(ms), 10))
	return req, nil
}
