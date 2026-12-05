// Package probes serves the three Kubernetes probe endpoints of one app.
//
//   - /startupz and /livez answer 503 until the app has finished starting, then /livez answers
//     200 as long as the process can answer. /livez checks no dependency: a liveness probe that
//     fails on a database outage makes the kubelet restart every replica at once.
//   - /readyz answers 200 only when the app has started, is not draining, and every required
//     dependency answers within its timeout.
//
// https://kubernetes.io/docs/concepts/workloads/pods/probes/
package probes

import (
	"context"
	"net/http"
	"sync/atomic"
	"time"
)

// Dependency reports an error when a required back end cannot serve.
type Dependency func(ctx context.Context) error

// App holds the state the probes report.
type App struct {
	Dependencies []Dependency
	Timeout      time.Duration // per dependency; 0 means 500 ms
	started      atomic.Bool
	draining     atomic.Bool
}

// Started marks the end of initialization (caches warm, migrations done).
func (a *App) Started() { a.started.Store(true) }

// Drain makes /readyz fail so the Pod leaves the Service before the process stops.
func (a *App) Drain() { a.draining.Store(true) }

// Routes registers /startupz, /livez and /readyz.
func (a *App) Routes(mux *http.ServeMux) {
	mux.HandleFunc("/startupz", a.live)
	mux.HandleFunc("/livez", a.live)
	mux.HandleFunc("/readyz", a.ready)
}

func (a *App) live(w http.ResponseWriter, _ *http.Request) {
	if !a.started.Load() {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusOK)
}

func (a *App) ready(w http.ResponseWriter, r *http.Request) {
	if !a.started.Load() || a.draining.Load() || !a.dependenciesOK(r.Context()) {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusOK)
}

func (a *App) dependenciesOK(ctx context.Context) bool {
	timeout := a.Timeout
	if timeout == 0 {
		timeout = 500 * time.Millisecond
	}
	for _, dep := range a.Dependencies {
		ctx, cancel := context.WithTimeout(ctx, timeout)
		err := dep(ctx)
		cancel()
		if err != nil {
			return false
		}
	}
	return true
}
