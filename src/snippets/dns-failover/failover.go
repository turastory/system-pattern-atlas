// Package dnsfailover is a health checker that moves a DNS name from a primary to a secondary
// address, the way Route 53 failover records answer.
//
// Choose answers with the primary while it is healthy, with the secondary when only the
// secondary is healthy, and with the primary when both are unhealthy
// (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html).
// A Target changes status only after Threshold probe results in a row disagree with it. Clients
// see the new answer only after resolvers' cached copies expire (the record's TTL).
package dnsfailover

import (
	"context"
	"net/http"
	"time"
)

// Target is one address behind the name, with its health check state.
type Target struct {
	Name      string
	URL       string // health check URL, e.g. http://192.0.2.10/healthz
	Threshold int    // results in a row needed to change status
	healthy   bool
	streak    int
	started   bool
}

// Record applies one probe result and reports the status after it.
func (t *Target) Record(passed bool) bool {
	if !t.started {
		t.healthy, t.started = true, true
	}
	if passed == t.healthy {
		t.streak = 0
		return t.healthy
	}
	t.streak++
	if t.streak >= t.Threshold {
		t.healthy, t.streak = passed, 0
	}
	return t.healthy
}

// Healthy reports the current status; a target that has not been probed counts as healthy.
func (t *Target) Healthy() bool { return !t.started || t.healthy }

// Probe sends one GET to the health check URL; 2xx and 3xx pass, like Route 53 HTTP checks.
func Probe(ctx context.Context, client *http.Client, url string) bool {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return false
	}
	resp, err := client.Do(req)
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode >= 200 && resp.StatusCode < 400
}

// Choose picks the record to answer with.
func Choose(primary, secondary *Target) *Target {
	if primary.Healthy() || !secondary.Healthy() {
		return primary
	}
	return secondary
}

// Run probes both targets every interval and calls publish whenever the answer changes, for
// example to update the zone and reload the authoritative server.
func Run(ctx context.Context, primary, secondary *Target, interval time.Duration, publish func(*Target)) {
	client := &http.Client{Timeout: interval / 2}
	current := Choose(primary, secondary)
	publish(current)
	tick := time.NewTicker(interval)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
			primary.Record(Probe(ctx, client, primary.URL))
			secondary.Record(Probe(ctx, client, secondary.URL))
			if next := Choose(primary, secondary); next != current {
				current = next
				publish(current)
			}
		}
	}
}
