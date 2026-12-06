package blackbox

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestProbeSucceedsAndReadsTheCertificateExpiry(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	defer srv.Close()
	r := Probe(context.Background(), srv.Client(), srv.URL)
	if !r.IsSuccess || r.StatusCode != 200 || r.Step != "" {
		t.Fatalf("got %+v, want success with 200", r)
	}
	if want := srv.Certificate().NotAfter; !r.EarliestCertExpiry.Equal(want) {
		t.Errorf("expiry %v, want %v", r.EarliestCertExpiry, want)
	}
}

func TestProbeFailsOnA5xxThatTheProcessServesHappily(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer srv.Close()
	r := Probe(context.Background(), srv.Client(), srv.URL)
	if r.IsSuccess || r.Step != "status" || r.StatusCode != 503 {
		t.Errorf("got %+v, want a status failure with 503", r)
	}
}

func TestProbeFailsTheHandshakeWithAnUntrustedCertificate(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	defer srv.Close()
	// Trust an empty pool: the server's certificate does not verify.
	client := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{RootCAs: x509.NewCertPool()}}}
	r := Probe(context.Background(), client, srv.URL)
	if r.IsSuccess || r.Step != "tls" {
		t.Errorf("got %+v, want a tls failure", r)
	}
}

func TestProbeFailsToConnectToAClosedPort(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	ln.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	r := Probe(ctx, http.DefaultClient, "http://"+addr+"/")
	if r.IsSuccess || r.Step != "connect" {
		t.Errorf("got %+v, want a connect failure", r)
	}
}

func TestProbeNamesADNSFailure(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	// .invalid never resolves (RFC 6761).
	r := Probe(ctx, http.DefaultClient, "http://shop.invalid/")
	if r.IsSuccess || r.Step != "dns" {
		t.Errorf("got %+v, want a dns failure", r)
	}
}
