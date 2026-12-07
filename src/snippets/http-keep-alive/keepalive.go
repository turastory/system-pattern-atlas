// Package httpkeepalive sets up both ends of reused HTTP/1.1 connections in Go.
//
// HTTP/1.1 keeps a connection open after a response unless either side sends Connection: close,
// so the next request skips the TCP (and TLS) handshake. Go's http.Transport keeps idle
// connections in a pool per host, but only DefaultMaxIdleConnsPerHost (2) of them: with more
// concurrent requests than that, every response beyond the second closes its connection and
// the next request dials again. Size the pool to the concurrency you expect.
//
// Either side may close an idle connection at any time. When the server closes one just as
// the client sends a new request on it, the request fails with a reset or EOF. Go resends
// such a request only when it is idempotent (GET, HEAD, OPTIONS, TRACE, or one carrying an
// Idempotency-Key header) and its body can be replayed; a POST gets the error. Keep the
// client's IdleConnTimeout shorter than the server's idle timeout, so the client always drops
// the connection first.
package httpkeepalive

import (
	"net"
	"net/http"
	"sync/atomic"
	"time"
)

// ClientIdleTimeout is the idle timeout for a client of a server that closes idle connections
// after serverIdle: shorter by margin, but at least half of serverIdle (zero would mean no
// limit in http.Transport).
func ClientIdleTimeout(serverIdle, margin time.Duration) time.Duration {
	return max(serverIdle-margin, serverIdle/2)
}

// TransportOptions are the pool settings of NewTransport.
type TransportOptions struct {
	// Concurrency is how many requests to one host run at once; that many connections stay
	// idle between bursts instead of DefaultMaxIdleConnsPerHost.
	Concurrency int
	// ServerIdle is the server's (or load balancer's) idle timeout, e.g. nginx keepalive_timeout.
	ServerIdle time.Duration
	// Margin is how much earlier than the server the client drops an idle connection.
	Margin time.Duration
}

// NewTransport clones http.DefaultTransport with an idle pool sized for o.Concurrency and an
// idle timeout below the server's.
func NewTransport(o TransportOptions) *http.Transport {
	t := http.DefaultTransport.(*http.Transport).Clone()
	t.MaxIdleConnsPerHost = o.Concurrency
	t.MaxIdleConns = max(t.MaxIdleConns, o.Concurrency)
	t.IdleConnTimeout = ClientIdleTimeout(o.ServerIdle, o.Margin)
	return t
}

// ConnCounter counts the connections a server accepts, through http.Server.ConnState.
type ConnCounter struct{ opened atomic.Int64 }

// Track is an http.Server ConnState hook.
func (c *ConnCounter) Track(_ net.Conn, state http.ConnState) {
	if state == http.StateNew {
		c.opened.Add(1)
	}
}

// Opened is the number of connections accepted so far.
func (c *ConnCounter) Opened() int64 { return c.opened.Load() }

// NewServer serves handler and closes a connection after it has been idle for idle. The
// counter, when given, sees every new connection.
func NewServer(addr string, handler http.Handler, idle time.Duration, counter *ConnCounter) *http.Server {
	s := &http.Server{
		Addr:              addr,
		Handler:           handler,
		IdleTimeout:       idle,
		ReadHeaderTimeout: 10 * time.Second,
	}
	if counter != nil {
		s.ConnState = counter.Track
	}
	return s
}
