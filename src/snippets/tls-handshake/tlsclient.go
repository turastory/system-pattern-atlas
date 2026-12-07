// Package tlshandshake builds Go HTTPS clients that pay for the TLS handshake as rarely as
// possible.
//
//   - MinVersion TLS 1.2 keeps old versions out; Go offers TLS 1.3 first, whose full handshake
//     takes one round trip instead of two.
//   - A shared ClientSessionCache lets a new connection resume an earlier session (session
//     tickets in TLS 1.2, PSK in TLS 1.3): the server skips its certificate, and TLS 1.2 saves a
//     round trip. Over TCP, Go's crypto/tls does not send 0-RTT early data (it does only for QUIC).
//   - Keep-alive connections skip the handshake altogether; Transport.TLSHandshakeTimeout bounds
//     the handshake of a new one.
package tlshandshake

import (
	"crypto/tls"
	"crypto/x509"
	"net/http"
	"time"
)

// NewTransport returns an HTTPS transport that trusts roots (nil: the system roots), resumes
// sessions through one cache shared by all its connections, and reuses idle connections.
func NewTransport(roots *x509.CertPool, maxVersion uint16) *http.Transport {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.TLSClientConfig = &tls.Config{
		RootCAs:            roots,
		MinVersion:         tls.VersionTLS12,
		MaxVersion:         maxVersion, // 0: the highest version Go supports
		ClientSessionCache: tls.NewLRUClientSessionCache(256),
	}
	transport.TLSHandshakeTimeout = 5 * time.Second
	transport.MaxIdleConnsPerHost = 32
	return transport
}

// Handshake describes the TLS handshake of one response's connection.
type Handshake struct {
	Version   string // "TLS 1.2" or "TLS 1.3"
	Resumed   bool   // the session came from the cache, so the server sent no certificate
	NewConn   bool   // false when the request reused a kept-alive connection
	Handshake time.Duration
}

// Describe reads the handshake facts of resp, with the handshake time measured by the caller
// (for example with net/http/httptrace TLSHandshakeStart and TLSHandshakeDone).
func Describe(resp *http.Response, newConn bool, took time.Duration) Handshake {
	return Handshake{
		Version:   tls.VersionName(resp.TLS.Version),
		Resumed:   resp.TLS.DidResume,
		NewConn:   newConn,
		Handshake: took,
	}
}
