// Package goldensignals records the four golden signals of a request-serving service: latency,
// traffic, errors and saturation.
//
// Instrument records every request's status and duration, labelled by outcome ("ok" or
// "error"), so the latency of failed requests stays apart from the latency of successful ones: a
// fast 500 would otherwise pull the latency down. Pool is the bounded set of workers a request
// needs; how busy it is and how many requests wait for it is the saturation signal.
//
// The recorded golden-signals runs on this page passed a Recorder backed by the Prometheus Go
// client (client_golang v1.25.0):
//
//	requests := prometheus.NewCounterVec(prometheus.CounterOpts{Name: "http_requests_total"},
//		[]string{"code"})
//	duration := prometheus.NewHistogramVec(prometheus.HistogramOpts{
//		Name: "http_request_duration_seconds", Buckets: buckets}, []string{"outcome"})
//
// and exposed the pool with a CounterFunc (worker_pool_busy_seconds_total from BusySeconds) and
// GaugeFuncs (worker_pool_in_use, worker_pool_queued, worker_pool_size).
//
// Read them in PromQL (golden-rules.yml has the same queries as recording rules):
//
//	Latency:    histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket{outcome="ok"}[1m])))
//	Traffic:    sum(rate(http_requests_total[1m]))
//	Errors:     sum(rate(http_requests_total{code=~"5.."}[1m])) / sum(rate(http_requests_total[1m]))
//	Saturation: rate(worker_pool_busy_seconds_total[1m]) / worker_pool_size
package goldensignals

import (
	"context"
	"net/http"
	"sync"
	"time"
)

// Recorder stores one finished request: its status code, outcome and duration in seconds.
type Recorder interface {
	Record(status int, outcome string, seconds float64)
}

// Outcome says how a status counts: a 5xx is the server's failure ("error"); everything else,
// including a 4xx, is "ok" for this service.
func Outcome(status int) string {
	if status >= 500 {
		return "error"
	}
	return "ok"
}

// Instrument wraps a handler so every request is recorded with its outcome. now is time.Now
// outside tests.
func Instrument(next http.Handler, rec Recorder, now func() time.Time) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := now()
		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r)
		rec.Record(sw.status, Outcome(sw.status), now().Sub(start).Seconds())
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

// Pool lets at most Size requests work at once; the rest wait in line. BusySeconds grows by the
// time workers spent busy, so its rate divided by Size is the pool's utilization.
type Pool struct {
	slots chan struct{}
	now   func() time.Time

	mu     sync.Mutex
	queued int
	busy   time.Duration
	starts map[int]time.Time
	next   int
}

// NewPool makes a pool of size workers. now is time.Now outside tests.
func NewPool(size int, now func() time.Time) *Pool {
	return &Pool{slots: make(chan struct{}, size), now: now, starts: map[int]time.Time{}}
}

// Do waits for a free worker, runs fn on it and gives the worker back. It returns ctx.Err()
// without running fn when ctx ends first.
func (p *Pool) Do(ctx context.Context, fn func()) error {
	p.mu.Lock()
	p.queued++
	p.mu.Unlock()
	select {
	case p.slots <- struct{}{}:
	case <-ctx.Done():
		p.mu.Lock()
		p.queued--
		p.mu.Unlock()
		return ctx.Err()
	}
	p.mu.Lock()
	p.queued--
	id := p.next
	p.next++
	p.starts[id] = p.now()
	p.mu.Unlock()
	defer func() {
		p.mu.Lock()
		p.busy += p.now().Sub(p.starts[id])
		delete(p.starts, id)
		p.mu.Unlock()
		<-p.slots
	}()
	fn()
	return nil
}

// Size is the number of workers.
func (p *Pool) Size() int { return cap(p.slots) }

// InUse is the number of busy workers now.
func (p *Pool) InUse() int { return len(p.slots) }

// Queued is the number of requests waiting for a worker now.
func (p *Pool) Queued() int {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.queued
}

// BusySeconds is the worker time spent so far, including the work still running.
func (p *Pool) BusySeconds() float64 {
	p.mu.Lock()
	defer p.mu.Unlock()
	total := p.busy
	at := p.now()
	for _, start := range p.starts {
		total += at.Sub(start)
	}
	return total.Seconds()
}
