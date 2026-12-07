// Package tcphandshake measures TCP connection setup from Go and keeps it off the request path.
//
//   - connect() returns once the server's SYN-ACK arrives, so a new connection costs one round
//     trip before the request can be sent. ConnectTime measures it.
//   - A SYN that finds the server's accept queue full is dropped and resent after 1 s, then on
//     Linux's schedule (SynSchedule). Set net.Dialer.Timeout well below the 131 s the kernel
//     waits by default, so a server that stopped accepting fails the call instead of holding it.
//   - Keeping connections open removes the handshake from later requests. http.Transport keeps
//     at most DefaultMaxIdleConnsPerHost (2) idle connections per host; raise
//     MaxIdleConnsPerHost to the number of concurrent requests to one host.
package tcphandshake

import (
	"context"
	"net"
	"net/http"
	"time"
)

// ConnectTime dials addr and returns the open connection and how long connect() took.
func ConnectTime(ctx context.Context, addr string, timeout time.Duration) (net.Conn, time.Duration, error) {
	dialer := net.Dialer{Timeout: timeout}
	start := time.Now()
	conn, err := dialer.DialContext(ctx, "tcp", addr)
	return conn, time.Since(start), err
}

// SynSchedule returns when a connect() whose SYNs go unanswered sends the SYN and each
// retransmission, and when it gives up (Linux ip-sysctl tcp_syn_retries and
// tcp_syn_linear_timeouts; initial RTO 1 s from RFC 6298).
func SynSchedule(synRetries, linearTimeouts int) (sends []time.Duration, giveUp time.Duration) {
	rto := time.Second
	var at time.Duration
	sends = []time.Duration{0}
	for count := 1; count <= synRetries+linearTimeouts; count++ {
		at += rto
		sends = append(sends, at)
		if count > linearTimeouts {
			rto *= 2
		}
	}
	return sends, at + rto
}

// NewTransport keeps up to maxIdlePerHost connections open per host between requests and
// bounds connect() with connectTimeout.
func NewTransport(maxIdlePerHost int, connectTimeout time.Duration) *http.Transport {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.DialContext = (&net.Dialer{Timeout: connectTimeout, KeepAlive: 30 * time.Second}).DialContext
	transport.MaxIdleConns = 0 // no limit across hosts
	transport.MaxIdleConnsPerHost = maxIdlePerHost
	transport.IdleConnTimeout = 90 * time.Second
	return transport
}
