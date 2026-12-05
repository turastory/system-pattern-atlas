// Package drstrategies routes traffic between a primary and a recovery Region the way DNS
// failover does: health checks against the primary endpoint, and after FailureThreshold failed
// checks in a row every new request goes to the recovery endpoint.
//
// Amazon Route 53 failover routing answers with the primary record while its health check is
// healthy and with the secondary record otherwise; a health check turns unhealthy after
// FailureThreshold consecutive failed checks.
// https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html
//
// Failing back is not automatic here: AWS recommends planning failback as its own operation.
package drstrategies

import "sync"

// Router picks the endpoint for new requests.
type Router struct {
	Primary          string
	Recovery         string
	FailureThreshold int

	mu       sync.Mutex
	misses   int
	failedAt int // check number at which the primary was declared failed; 0 while healthy
	checks   int
}

// Check records one health check of the primary endpoint.
func (r *Router) Check(ok bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.checks++
	if r.failedAt > 0 {
		return
	}
	if ok {
		r.misses = 0
		return
	}
	r.misses++
	if r.misses >= r.FailureThreshold {
		r.failedAt = r.checks
	}
}

// Target is the endpoint new requests should go to.
func (r *Router) Target() string {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.failedAt > 0 {
		return r.Recovery
	}
	return r.Primary
}

// FailedOver reports whether traffic has moved to the recovery Region.
func (r *Router) FailedOver() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.failedAt > 0
}

// FailBack sends traffic to the primary again, once it has been rebuilt and resynchronized.
func (r *Router) FailBack() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.failedAt = 0
	r.misses = 0
}
