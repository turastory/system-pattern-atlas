package tlshandshake

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"io"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"testing"
	"time"
)

func newServer(t *testing.T) (*httptest.Server, *x509.CertPool) {
	t.Helper()
	server := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "ok")
	}))
	server.StartTLS()
	t.Cleanup(server.Close)
	roots := x509.NewCertPool()
	roots.AddCert(server.Certificate())
	return server, roots
}

// get sends one request and reports its connection's handshake.
func get(t *testing.T, transport http.RoundTripper, url string) Handshake {
	t.Helper()
	var started time.Time
	var took time.Duration
	newConn := false
	trace := &httptrace.ClientTrace{
		GotConn:           func(info httptrace.GotConnInfo) { newConn = !info.Reused },
		TLSHandshakeStart: func() { started = time.Now() },
		TLSHandshakeDone:  func(tls.ConnectionState, error) { took = time.Since(started) },
	}
	ctx := httptrace.WithClientTrace(context.Background(), trace)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	resp, err := (&http.Client{Transport: transport}).Do(req)
	if err != nil {
		t.Fatal(err)
	}
	// Reading the body to the end returns the connection to the pool and, in TLS 1.3, lets
	// the client read the NewSessionTicket the server sent after the handshake.
	_, _ = io.Copy(io.Discard, resp.Body)
	_ = resp.Body.Close()
	return Describe(resp, newConn, took)
}

func TestResumesOnNewConnections(t *testing.T) {
	server, roots := newServer(t)
	for _, version := range []uint16{tls.VersionTLS12, tls.VersionTLS13} {
		transport := NewTransport(roots, version)
		transport.DisableKeepAlives = true // every request opens a new connection
		first := get(t, transport, server.URL)
		second := get(t, transport, server.URL)
		if first.Version != tls.VersionName(version) || first.Resumed {
			t.Fatalf("first: %+v", first)
		}
		if !second.NewConn || !second.Resumed {
			t.Fatalf("%s second connection did not resume: %+v", tls.VersionName(version), second)
		}
	}
}

func TestKeepAliveSkipsTheHandshake(t *testing.T) {
	server, roots := newServer(t)
	transport := NewTransport(roots, 0)
	first := get(t, transport, server.URL)
	second := get(t, transport, server.URL)
	if first.Version != "TLS 1.3" || !first.NewConn {
		t.Fatalf("first: %+v", first)
	}
	if second.NewConn || second.Handshake != 0 {
		t.Fatalf("second request made a handshake: %+v", second)
	}
}
