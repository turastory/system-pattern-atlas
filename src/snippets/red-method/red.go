// Package redmethod records the three RED numbers of every request a service answers: Rate (how
// many arrive), Errors (how many fail) and Duration (how long each took), labelled by route.
//
// Record gets the route pattern, never the raw path: "/api/items/{id}" stays one label value
// however many ids there are. The recorded red-method runs on this page passed a Recorder backed
// by the Prometheus Go client (client_golang v1.25.0):
//
//	requests := prometheus.NewCounterVec(prometheus.CounterOpts{
//		Name: "http_requests_total",
//	}, []string{"route", "code"})
//	duration := prometheus.NewHistogramVec(prometheus.HistogramOpts{
//		Name:    "http_request_duration_seconds",
//		Buckets: []float64{0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10},
//	}, []string{"route"})
//
//	func (p promRecorder) Record(route string, status int, seconds float64) {
//		p.requests.WithLabelValues(route, strconv.Itoa(status)).Inc()
//		p.duration.WithLabelValues(route).Observe(seconds)
//	}
//
// Read them per route in PromQL (red-rules.yml has the same queries as recording rules):
//
//	Rate:     sum by (route) (rate(http_requests_total[1m]))
//	Errors:   sum by (route) (rate(http_requests_total{code=~"5.."}[1m]))
//	            / sum by (route) (rate(http_requests_total[1m]))
//	Duration: histogram_quantile(0.99, sum by (route, le) (rate(http_request_duration_seconds_bucket[1m])))
package redmethod

import (
	"net/http"
	"time"
)

// Recorder stores one finished request: its route pattern, status code and duration in seconds.
type Recorder interface {
	Record(route string, status int, seconds float64)
}

// IsError says whether a status counts as an error: a 5xx is the server's failure. A 4xx is the
// caller's mistake and stays out of the error ratio.
func IsError(status int) bool { return status >= 500 }

// Instrument wraps the handler of one route so every request is recorded. now is time.Now
// outside tests. A handler that panics is recorded as a 500 before the panic goes on.
func Instrument(route string, next http.Handler, rec Recorder, now func() time.Time) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := now()
		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		defer func() {
			if p := recover(); p != nil {
				rec.Record(route, http.StatusInternalServerError, now().Sub(start).Seconds())
				panic(p)
			}
			rec.Record(route, sw.status, now().Sub(start).Seconds())
		}()
		next.ServeHTTP(sw, r)
	})
}

// statusWriter keeps the status the handler wrote; a handler that never calls WriteHeader
// answered 200.
type statusWriter struct {
	http.ResponseWriter
	status      int
	wroteHeader bool
}

func (w *statusWriter) WriteHeader(status int) {
	if !w.wroteHeader {
		w.status = status
		w.wroteHeader = true
	}
	w.ResponseWriter.WriteHeader(status)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	w.wroteHeader = true
	return w.ResponseWriter.Write(b)
}
