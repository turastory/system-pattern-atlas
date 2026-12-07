// Package gracefulshutdown stops an HTTP server without dropping the requests it has accepted.
//
// On SIGTERM a server should stop taking new work, finish what it has, and exit before the
// platform kills it. With net/http that is http.Server.Shutdown: it closes the listeners, closes
// idle connections, and waits for active ones to go idle. While it runs, every response carries
// "Connection: close", so a client that keeps connections alive moves to another server.
//
// In Kubernetes the Pod's removal from the Service's EndpointSlices starts at the same time as
// SIGTERM, so for a moment new connections still arrive. Keep serving through that moment with a
// preStop sleep (deployment.yaml) or with Delay below, then shut down.
//
// The recorded graceful-shutdown runs on this page ran this code in every Pod.
package gracefulshutdown

import (
	"context"
	"errors"
	"net"
	"net/http"
	"sync/atomic"
	"time"
)

// Options says how long a shutdown may take.
type Options struct {
	// Delay keeps the server serving normally after the signal, before Shutdown starts. Use it
	// when the platform cannot run a preStop sleep; leave it 0 when one does.
	Delay time.Duration
	// Timeout bounds how long Shutdown waits for active requests. Requests still running after
	// it are cut off. Delay plus Timeout must fit in the platform's grace period
	// (terminationGracePeriodSeconds minus the preStop sleep in Kubernetes).
	Timeout time.Duration
}

// Tracker counts requests in progress and reports readiness.
type Tracker struct {
	stopping atomic.Bool
	inFlight atomic.Int64
}

// InFlight is the number of requests that have started and not yet returned.
func (t *Tracker) InFlight() int64 { return t.inFlight.Load() }

// Stopping makes Readyz fail from now on; requests that still arrive are served.
func (t *Tracker) Stopping() { t.stopping.Store(true) }

// Wrap counts every request while its handler runs.
func (t *Tracker) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.inFlight.Add(1)
		defer t.inFlight.Add(-1)
		next.ServeHTTP(w, r)
	})
}

// Readyz answers 200 until Stopping, then 503.
func (t *Tracker) Readyz() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if t.stopping.Load() {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
	})
}

// Run serves srv on ln until ctx is done (cancel it on SIGTERM), then shuts down: Stopping,
// Delay, and Shutdown bounded by Timeout. It returns nil when every request finished, or
// context.DeadlineExceeded when Timeout cut some off (srv.Close closes their connections).
func Run(ctx context.Context, srv *http.Server, ln net.Listener, t *Tracker, opt Options) error {
	served := make(chan error, 1)
	go func() { served <- srv.Serve(ln) }()
	select {
	case err := <-served:
		return err
	case <-ctx.Done():
	}
	t.Stopping()
	time.Sleep(opt.Delay)
	shutdownCtx, cancel := context.WithTimeout(context.Background(), opt.Timeout)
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
