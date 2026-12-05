// Package grayfailure decides when a host should stop getting traffic, two ways, with Envoy's
// parameter names. Same rules as grayFailure.ts in this folder.
//
//   - ActiveHealthCheck counts probe results in a row. It only sees what the probe path
//     exercises: a host whose /healthz still answers 200 stays in.
//   - OutlierDetector counts real responses. After Consecutive5xx server errors in a row a host
//     is ejected for BaseEjectionTime times the number of its ejections, as long as the share of
//     hosts out, this one included, stays within MaxEjectionPercent.
//
// https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/cluster/v3/outlier_detection.proto
package grayfailure

import "time"

// ActiveHealthCheck tracks one host's probe results.
type ActiveHealthCheck struct {
	UnhealthyThreshold, HealthyThreshold int
	Healthy                              bool
	failures, successes                  int
}

// NewActiveHealthCheck starts healthy, like a host that passed its first probe.
func NewActiveHealthCheck(unhealthy, healthy int) *ActiveHealthCheck {
	return &ActiveHealthCheck{UnhealthyThreshold: unhealthy, HealthyThreshold: healthy, Healthy: true}
}

// Record adds one probe result.
func (c *ActiveHealthCheck) Record(ok bool) {
	if ok {
		c.failures, c.successes = 0, c.successes+1
		if !c.Healthy && c.successes >= c.HealthyThreshold {
			c.Healthy = true
		}
		return
	}
	c.successes, c.failures = 0, c.failures+1
	if c.Healthy && c.failures >= c.UnhealthyThreshold {
		c.Healthy = false
	}
}

// OutlierConfig holds the consecutive 5xx settings.
type OutlierConfig struct {
	Consecutive5xx     int
	BaseEjectionTime   time.Duration
	MaxEjectionPercent int
}

type hostState struct {
	consecutive, ejections int
	ejectedUntil           time.Time
}

// OutlierDetector ejects hosts whose real responses fail in a row.
type OutlierDetector struct {
	config OutlierConfig
	hosts  map[string]*hostState
}

// NewOutlierDetector tracks the given hosts.
func NewOutlierDetector(hosts []string, config OutlierConfig) *OutlierDetector {
	d := &OutlierDetector{config: config, hosts: map[string]*hostState{}}
	for _, h := range hosts {
		d.hosts[h] = &hostState{}
	}
	return d
}

// IsEjected reports whether host is out of the load balancing set at now.
func (d *OutlierDetector) IsEjected(host string, now time.Time) bool {
	s, ok := d.hosts[host]
	return ok && s.ejectedUntil.After(now)
}

// Record adds one response and reports whether it ejected the host.
func (d *OutlierDetector) Record(host string, status int, now time.Time) bool {
	s, ok := d.hosts[host]
	if !ok {
		return false
	}
	if status < 500 {
		s.consecutive = 0
		return false
	}
	s.consecutive++
	if s.consecutive < d.config.Consecutive5xx || d.IsEjected(host, now) {
		return false
	}
	out := 0
	for name := range d.hosts {
		if d.IsEjected(name, now) {
			out++
		}
	}
	// Envoy checks the share out after this ejection: with 3 hosts and the default 10%, none.
	if (out+1)*100 > d.config.MaxEjectionPercent*len(d.hosts) {
		return false
	}
	s.ejections++
	s.consecutive = 0
	s.ejectedUntil = now.Add(d.config.BaseEjectionTime * time.Duration(s.ejections))
	return true
}
