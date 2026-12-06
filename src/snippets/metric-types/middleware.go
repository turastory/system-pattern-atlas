// Package metrictypes instruments an HTTP handler with the three metric types a request needs:
// a counter for how many were served, a gauge for how many are in progress, and a histogram for
// how long they took.
//
// The interfaces match the Prometheus Go client (client_golang): a prometheus.Counter has Inc,
// a prometheus.Gauge has Inc and Dec, and a prometheus.Histogram or prometheus.Summary has
// Observe. The recorded metric-types runs on this page passed client_golang v1.25.0 metrics in.
//
//	requests := prometheus.NewCounter(prometheus.CounterOpts{Name: "demo_requests_total"})
//	inFlight := prometheus.NewGauge(prometheus.GaugeOpts{Name: "demo_requests_in_flight"})
//	duration := prometheus.NewHistogram(prometheus.HistogramOpts{
//		Name:    "demo_request_duration_seconds",
//		Buckets: prometheus.DefBuckets,
//	})
//	handler := metrictypes.Instrument(app, metrictypes.Metrics{requests, inFlight, duration}, time.Now)
//
// Read them in PromQL as rate(demo_requests_total[5m]) for requests per second (rate adjusts
// for the counter resetting to zero when the process restarts), demo_requests_in_flight as is,
// and histogram_quantile(0.99, sum by (le) (rate(demo_request_duration_seconds_bucket[5m])))
// for the 99th percentile across every instance.
package metrictypes

import (
	"net/http"
	"time"
)

// Counter only goes up. Inc adds one.
type Counter interface{ Inc() }

// Gauge goes up and down.
type Gauge interface {
	Inc()
	Dec()
}

// Observer records one observation, in seconds for a duration.
type Observer interface{ Observe(float64) }

// Metrics are the three metrics one handler updates.
type Metrics struct {
	// Requests counts served requests: demo_requests_total.
	Requests Counter
	// InFlight is the number of requests being served right now: demo_requests_in_flight.
	InFlight Gauge
	// Duration observes each request's duration in seconds: demo_request_duration_seconds.
	Duration Observer
}

// Instrument wraps next so every request updates m. now is time.Now outside tests.
func Instrument(next http.Handler, m Metrics, now func() time.Time) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := now()
		m.InFlight.Inc()
		defer func() {
			m.InFlight.Dec()
			m.Requests.Inc()
			m.Duration.Observe(now().Sub(start).Seconds())
		}()
		next.ServeHTTP(w, r)
	})
}
