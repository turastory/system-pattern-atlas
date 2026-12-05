// Package healthcheck serves two health endpoints for one instance.
//
//   - Live (/healthz): answers 200 while the process can answer. It checks no dependency, so a
//     database outage does not make every instance fail it at once.
//   - Ready (/healthz/deep): runs every dependency check with its own timeout and answers 503 when
//     one fails, so a load balancer stops sending this instance requests it cannot serve.
//
// A deep check fails on every instance at once when a shared dependency fails. Pair it with a
// load balancer that fails open (Envoy's panic threshold, ALB, NLB) or keep shared dependencies
// out of it. https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks
package healthcheck

import (
	"context"
	"encoding/json"
	"net/http"
	"sort"
	"time"
)

// Check reports an error when the dependency cannot serve.
type Check func(ctx context.Context) error

// Checker holds the dependency checks of the deep endpoint.
type Checker struct {
	Checks  map[string]Check
	Timeout time.Duration // per check; 0 means 200 ms
}

// Live answers 200 without touching any dependency.
func (c *Checker) Live(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusOK)
}

// Ready runs every check concurrently, each bounded by Timeout, and answers 200 only if all pass.
// The body names the failing checks.
func (c *Checker) Ready(w http.ResponseWriter, r *http.Request) {
	failed := c.Run(r.Context())
	w.Header().Set("Content-Type", "application/json")
	if len(failed) > 0 {
		w.WriteHeader(http.StatusServiceUnavailable)
	} else {
		w.WriteHeader(http.StatusOK)
	}
	json.NewEncoder(w).Encode(map[string]any{"failed": failed})
}

// Run returns the names of the checks that failed, sorted.
func (c *Checker) Run(ctx context.Context) []string {
	timeout := c.Timeout
	if timeout == 0 {
		timeout = 200 * time.Millisecond
	}
	type result struct {
		name string
		err  error
	}
	results := make(chan result, len(c.Checks))
	for name, check := range c.Checks {
		go func() {
			ctx, cancel := context.WithTimeout(ctx, timeout)
			defer cancel()
			done := make(chan error, 1)
			go func() { done <- check(ctx) }()
			select {
			case err := <-done:
				results <- result{name, err}
			case <-ctx.Done():
				results <- result{name, ctx.Err()}
			}
		}()
	}
	failed := []string{}
	for range c.Checks {
		if res := <-results; res.err != nil {
			failed = append(failed, res.name)
		}
	}
	sort.Strings(failed)
	return failed
}
