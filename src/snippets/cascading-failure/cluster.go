// Package cascade holds three caller-side guards against a cascading failure, with Envoy's rules
// (Envoy v1.36.4):
//   - HealthChecker: a host is marked unhealthy after UnhealthyThreshold failed checks in a row
//     and healthy again after HealthyThreshold passing checks in a row. A check fails when the
//     host does not answer within Timeout.
//   - RoutableHosts: the healthy panic threshold. The load balancer uses only healthy hosts,
//     unless the healthy share is below HealthyPanicThreshold percent; then it uses all hosts,
//     so failed checks cannot pile the whole load onto the last healthy ones. 0 disables it.
//   - RequestLimit: the max_requests circuit breaker. A request over the limit fails at once
//     instead of holding a caller's goroutine.
package cascade

import (
	"sync"
	"time"
)

type HealthCheckConfig struct {
	Timeout            time.Duration // timeout
	Interval           time.Duration // interval
	UnhealthyThreshold int           // unhealthy_threshold
	HealthyThreshold   int           // healthy_threshold
}

// HealthChecker tracks one host. This example starts every host healthy.
type HealthChecker struct {
	mu            sync.Mutex
	config        HealthCheckConfig
	healthy       bool
	failuresInRow int
	passesInRow   int
}

func NewHealthChecker(config HealthCheckConfig) *HealthChecker {
	return &HealthChecker{config: config, healthy: true}
}

func (c *HealthChecker) Healthy() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.healthy
}

// Record records one check. answered is false when the host did not answer at all.
func (c *HealthChecker) Record(took time.Duration, answered bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if answered && took <= c.config.Timeout {
		c.failuresInRow = 0
		c.passesInRow++
		if !c.healthy && c.passesInRow >= c.config.HealthyThreshold {
			c.healthy = true
		}
		return
	}
	c.passesInRow = 0
	c.failuresInRow++
	if c.healthy && c.failuresInRow >= c.config.UnhealthyThreshold {
		c.healthy = false
	}
}

// RoutableHosts returns the indexes the load balancer may pick: healthy hosts, or every host
// when the healthy share is below healthyPanicThreshold percent.
func RoutableHosts(healthy []bool, healthyPanicThreshold float64) []int {
	all := make([]int, 0, len(healthy))
	up := make([]int, 0, len(healthy))
	for i, ok := range healthy {
		all = append(all, i)
		if ok {
			up = append(up, i)
		}
	}
	healthyPercent := 0.0
	if len(healthy) > 0 {
		healthyPercent = 100 * float64(len(up)) / float64(len(healthy))
	}
	if healthyPercent < healthyPanicThreshold {
		return all
	}
	return up
}

// RequestLimit is the max_requests circuit breaker for one cluster.
type RequestLimit struct {
	mu          sync.Mutex
	maxRequests int
	active      int
}

func NewRequestLimit(maxRequests int) *RequestLimit {
	return &RequestLimit{maxRequests: maxRequests}
}

// TryAcquire takes a slot, or returns false when maxRequests are already in flight.
func (l *RequestLimit) TryAcquire() bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.active >= l.maxRequests {
		return false
	}
	l.active++
	return true
}

func (l *RequestLimit) Release() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.active > 0 {
		l.active--
	}
}
