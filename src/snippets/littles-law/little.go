// Package littleslaw measures the three numbers of Little's law on a server and sizes a worker
// pool from them, the way little.ts does:
//   - Meter counts arrivals, completions and the summed latency, and keeps the area under the
//     in-flight count over time, so L is a time average and not the gauge at one instant;
//   - Window.LambdaW is λW from the request counter and the mean latency, the estimate of L a
//     dashboard can compute; the two agree when the system is stable over the window;
//   - Workers sizes a pool from target throughput and service time: λW is the mean number busy,
//     and a utilization below 1 leaves room for bursts.
package littleslaw

import (
	"errors"
	"math"
	"net/http"
	"sync"
	"time"
)

// Meter records what Little's law relates over one observation window. The zero value is not
// usable; call NewMeter. Safe for concurrent use.
type Meter struct {
	mu        sync.Mutex
	now       func() time.Time
	start     time.Time
	last      time.Time
	inFlight  int
	area      float64 // request-seconds under the in-flight count since start
	arrivals  int
	completed int
	latency   time.Duration // summed time in system of completed requests
}

// NewMeter starts a window at now(). Pass time.Now in production and a fake clock in tests.
func NewMeter(now func() time.Time) *Meter {
	t := now()
	return &Meter{now: now, start: t, last: t}
}

// advance adds the area since the last change. Callers hold mu.
func (m *Meter) advance(t time.Time) {
	m.area += float64(m.inFlight) * t.Sub(m.last).Seconds()
	m.last = t
}

// Begin counts an arrival and returns the function that counts its departure.
func (m *Meter) Begin() (done func()) {
	m.mu.Lock()
	arrived := m.now()
	m.advance(arrived)
	m.inFlight++
	m.arrivals++
	m.mu.Unlock()
	var once sync.Once
	return func() {
		once.Do(func() {
			m.mu.Lock()
			defer m.mu.Unlock()
			left := m.now()
			m.advance(left)
			m.inFlight--
			m.completed++
			m.latency += left.Sub(arrived)
		})
	}
}

// InFlight is the number in the system now: the gauge a scraper samples.
func (m *Meter) InFlight() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.inFlight
}

// Middleware counts every request from the moment the handler is entered until it returns, so
// time spent waiting for a worker inside next counts as time in the system.
func (m *Meter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		done := m.Begin()
		defer done()
		next.ServeHTTP(w, r)
	})
}

// Window holds the averages since NewMeter.
type Window struct {
	Elapsed   time.Duration
	Arrivals  int
	Completed int
	L         float64 // time-average number in the system
	Lambda    float64 // arrivals per second
	W         float64 // mean seconds in the system of the completed requests
	InFlight  int     // number in the system at the end of the window
}

// Snapshot reads the window up to now.
func (m *Meter) Snapshot() Window {
	m.mu.Lock()
	defer m.mu.Unlock()
	t := m.now()
	m.advance(t)
	elapsed := t.Sub(m.start)
	w := Window{Elapsed: elapsed, Arrivals: m.arrivals, Completed: m.completed, InFlight: m.inFlight}
	if s := elapsed.Seconds(); s > 0 {
		w.L = m.area / s
		w.Lambda = float64(m.arrivals) / s
	}
	if m.completed > 0 {
		w.W = (m.latency / time.Duration(m.completed)).Seconds()
	}
	return w
}

// LambdaW is the estimate of L from the arrival rate and the mean latency.
func (w Window) LambdaW() float64 { return w.Lambda * w.W }

// RelativeError is |L - λW| / L, the gap between the measured time average and the estimate.
func (w Window) RelativeError() float64 {
	if w.L == 0 {
		return 0
	}
	return math.Abs(w.L-w.LambdaW()) / w.L
}

// ErrUtilization means a target utilization outside (0, 1].
var ErrUtilization = errors.New("littleslaw: utilization must be in (0, 1]")

// Workers is the pool size that carries rps requests per second, each holding a worker for
// service, with the pool busy at most utilization of the time on average. rps * service is the
// mean number of busy workers (Little's law applied to the workers alone); fewer workers than
// that cannot keep up, and the queue in front of them grows for as long as the load lasts.
func Workers(rps float64, service time.Duration, utilization float64) (int, error) {
	if utilization <= 0 || utilization > 1 {
		return 0, ErrUtilization
	}
	busy := rps * service.Seconds()
	// Round before the ceiling so 300 * 0.02 / 0.75 is 8 and not 9 from float error.
	return int(math.Ceil(math.Round(busy/utilization*1e9) / 1e9)), nil
}
