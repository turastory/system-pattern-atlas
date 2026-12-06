// Package bluegreen is the app both environments run in a blue-green deployment. The two copies
// differ only in Version ("blue" or "green"), which every response carries in X-Version so a
// client can tell which environment answered.
//
// The old environment must not stop the moment the router switches: requests the router sent
// before the switch are still running there, and clients may still hold keep-alive connections
// to it. Run stops the server with http.Server.Shutdown, which closes the listener and idle
// connections first and then waits for active requests, up to a drain timeout.
//
// The recorded blue-green runs on this page ran this code in the bg-blue and bg-green containers.
package bluegreen

import (
	"context"
	"errors"
	"net"
	"net/http"
	"strconv"
	"sync/atomic"
	"time"
)

// Server tags responses with its version and counts the requests still running.
type Server struct {
	Version  string
	inFlight atomic.Int64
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

// InFlight is the number of requests still running.
func (s *Server) InFlight() int64 { return s.inFlight.Load() }

// Work answers after ?ms= milliseconds, standing in for a request that takes that long.
func Work() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ms, _ := strconv.Atoi(r.URL.Query().Get("ms"))
		select {
		case <-time.After(time.Duration(ms) * time.Millisecond):
			_, _ = w.Write([]byte("ok\n"))
		case <-r.Context().Done():
		}
	})
}

// Run serves on ln until ctx is done, then drains: no new connections, idle keep-alive
// connections closed, active requests given up to drain to finish. Requests still running after
// that are cut off, and Run returns context.DeadlineExceeded.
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
