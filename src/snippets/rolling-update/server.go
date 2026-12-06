// Package rollingupdate is the app a Kubernetes Deployment replaces during a rolling update.
//
//   - /readyz answers 503 until the app has warmed up and again once it starts terminating, so
//     the readiness probe keeps a new Pod out of the Service until it can serve, and the rollout
//     waits for it before removing the next old Pod.
//   - Work runs a request in one of a fixed number of slots and answers 503 when no slot frees up
//     within QueueTimeout, so a replica's capacity is Slots / request time. With fewer replicas
//     than the load needs, requests start failing.
//   - Run drains on shutdown with http.Server.Shutdown: it closes the listener and idle
//     connections, then waits for active requests up to a drain timeout.
//
// Kubernetes sends SIGTERM and removes the Pod from EndpointSlices at the same time, so for a
// moment new connections can still arrive after SIGTERM. A preStop sleep in the Pod spec keeps
// the process serving through that moment (deployment.yaml).
//
// The recorded rolling-update runs on this page ran this code in every Pod.
package rollingupdate

import (
	"context"
	"errors"
	"net"
	"net/http"
	"strconv"
	"sync/atomic"
	"time"
)

// Server tags responses with its version and limits concurrent work.
type Server struct {
	Version      string
	QueueTimeout time.Duration
	slots        chan struct{}
	warm         atomic.Bool
	terminating  atomic.Bool
	inFlight     atomic.Int64
}

// New returns a server that runs at most slots requests at once.
func New(version string, slots int, queueTimeout time.Duration) *Server {
	return &Server{Version: version, QueueTimeout: queueTimeout, slots: make(chan struct{}, slots)}
}

// Warmed marks the end of start-up work (caches loaded, connections open).
func (s *Server) Warmed() { s.warm.Store(true) }

// Terminating makes /readyz fail; requests that still arrive are served.
func (s *Server) Terminating() { s.terminating.Store(true) }

// Ready is what /readyz reports.
func (s *Server) Ready() bool { return s.warm.Load() && !s.terminating.Load() }

// InFlight is the number of requests running or waiting for a slot.
func (s *Server) InFlight() int64 { return s.inFlight.Load() }

// Readyz answers 200 when the server can take traffic, 503 otherwise.
func (s *Server) Readyz() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if !s.Ready() {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
	})
}

// Wrap sets X-Version on every response and counts the request while it runs.
func (s *Server) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.inFlight.Add(1)
		defer s.inFlight.Add(-1)
		w.Header().Set("X-Version", s.Version)
		next.ServeHTTP(w, r)
	})
}

// Work answers after ?ms= milliseconds in a slot. Before warm-up it answers 503 at once; when no
// slot frees up within QueueTimeout it answers 503.
func (s *Server) Work() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !s.warm.Load() {
			http.Error(w, "warming up", http.StatusServiceUnavailable)
			return
		}
		wait := time.NewTimer(s.QueueTimeout)
		defer wait.Stop()
		select {
		case s.slots <- struct{}{}:
		case <-wait.C:
			http.Error(w, "busy", http.StatusServiceUnavailable)
			return
		case <-r.Context().Done():
			return
		}
		defer func() { <-s.slots }()
		ms, _ := strconv.Atoi(r.URL.Query().Get("ms"))
		select {
		case <-time.After(time.Duration(ms) * time.Millisecond):
			_, _ = w.Write([]byte("ok\n"))
		case <-r.Context().Done():
		}
	})
}

// Run serves on ln until ctx is done, then drains: no new connections, idle connections closed,
// active requests given up to drain to finish. Requests still running after that are cut off,
// and Run returns context.DeadlineExceeded.
func Run(ctx context.Context, srv *http.Server, ln net.Listener, drain time.Duration) error {
	served := make(chan error, 1)
	go func() { served <- srv.Serve(ln) }()
	select {
	case err := <-served:
		return err
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), drain)
	defer cancel()
	err := srv.Shutdown(shutdownCtx)
	if errors.Is(err, context.DeadlineExceeded) {
		_ = srv.Close()
	}
	if serveErr := <-served; !errors.Is(serveErr, http.ErrServerClosed) {
		return serveErr
	}
	return err
}
