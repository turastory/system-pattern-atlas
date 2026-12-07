// Package slislo counts the events of two service level indicators (SLIs) and checks them
// against service level objectives (SLOs).
//
// An SLI here is the share of good events among valid events, from 0 (nothing works) to 1
// (nothing is broken):
//
//   - availability: every request is valid; a request is good unless it ends in a 5xx.
//   - latency: every successful request is valid; it is good when it took at most Threshold.
//
// Instrument wraps a handler and hands every finished request to a Recorder. Events is a
// Recorder that keeps the four counts in memory; the recorded sli-slo runs on this page passed a
// Recorder backed by the Prometheus Go client (client_golang v1.25.0) instead:
//
//	requests := prometheus.NewCounterVec(prometheus.CounterOpts{Name: "http_requests_total"},
//		[]string{"code"})
//	duration := prometheus.NewHistogram(prometheus.HistogramOpts{
//		Name: "http_request_duration_seconds", Buckets: buckets}) // buckets include 0.1
//
// and read the SLIs in PromQL (slo-rules.yml has the same queries as recording rules):
//
//	Availability: sum(rate(http_requests_total{code!~"5.."}[5m])) / sum(rate(http_requests_total[5m]))
//	Latency:      sum(rate(http_request_duration_seconds_bucket{le="0.1"}[5m]))
//	              / sum(rate(http_request_duration_seconds_count[5m]))
//
// Counted inside the server, both miss requests that never reach it, such as the 502s a load
// balancer returns while the server is down.
package slislo

import (
	"net/http"
	"sync"
	"time"
)

// Recorder stores one finished request: its status code and duration in seconds.
type Recorder interface {
	Record(status int, seconds float64)
}

// Instrument wraps a handler so every request is recorded. now is time.Now outside tests.
func Instrument(next http.Handler, rec Recorder, now func() time.Time) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := now()
		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r)
		rec.Record(sw.status, now().Sub(start).Seconds())
	})
}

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

// Counts is one SLI's events: Good among Valid.
type Counts struct {
	Good  int64
	Valid int64
}

// Ratio is Good / Valid; with no valid events nothing was broken, so it is 1.
func (c Counts) Ratio() float64 {
	if c.Valid == 0 {
		return 1
	}
	return float64(c.Good) / float64(c.Valid)
}

// Meets reports whether the SLI reached the objective, such as 0.999 for 99.9%.
func (c Counts) Meets(objective float64) bool {
	return c.Ratio() >= objective
}

// Events counts the availability and latency SLIs of every recorded request.
type Events struct {
	// Threshold is the latency SLI's limit in seconds, such as 0.1.
	Threshold float64

	mu           sync.Mutex
	availability Counts
	latency      Counts
}

// Record classifies one request into both SLIs.
func (e *Events) Record(status int, seconds float64) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.availability.Valid++
	if status >= 500 {
		return
	}
	e.availability.Good++
	e.latency.Valid++
	if seconds <= e.Threshold {
		e.latency.Good++
	}
}

// Availability is the availability SLI's events so far.
func (e *Events) Availability() Counts {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.availability
}

// Latency is the latency SLI's events so far.
func (e *Events) Latency() Counts {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.latency
}
