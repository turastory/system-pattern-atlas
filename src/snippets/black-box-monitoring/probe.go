// Package blackbox probes a URL from outside the way a user would reach it: resolve the name,
// connect, do the TLS handshake against trusted roots, send the request and check the status.
// It reports what blackbox_exporter's http prober reports as probe_success,
// probe_http_status_code, probe_duration_seconds and probe_ssl_earliest_cert_expiry, plus the
// step that failed.
//
// The recorded black-box-monitoring runs on this page used blackbox_exporter v0.30.0 itself
// (blackbox.yml); this file shows the same checks in a few lines of Go.
package blackbox

import (
	"context"
	"crypto/tls"
	"errors"
	"net"
	"net/http"
	"time"
)

// Result of one probe.
type Result struct {
	IsSuccess bool
	// Step is "dns", "connect", "tls", "status" or "" on success.
	Step       string
	StatusCode int
	Duration   time.Duration
	// EarliestCertExpiry is the soonest NotAfter in the chain the server sent (zero for HTTP).
	EarliestCertExpiry time.Time
}

// Probe sends one GET to url with client and checks for a 2xx answer within ctx.
func Probe(ctx context.Context, client *http.Client, url string) Result {
	start := time.Now()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return Result{Step: "request"}
	}
	res, err := client.Do(req)
	r := Result{Duration: time.Since(start)}
	if err != nil {
		r.Step = step(err)
		return r
	}
	defer res.Body.Close()
	r.StatusCode = res.StatusCode
	if res.TLS != nil {
		for _, cert := range res.TLS.PeerCertificates {
			if r.EarliestCertExpiry.IsZero() || cert.NotAfter.Before(r.EarliestCertExpiry) {
				r.EarliestCertExpiry = cert.NotAfter
			}
		}
	}
	if res.StatusCode < 200 || res.StatusCode > 299 {
		r.Step = "status"
		return r
	}
	r.IsSuccess = true
	return r
}

// step names where a request failed before an answer came back.
func step(err error) string {
	var dnsErr *net.DNSError
	var certErr *tls.CertificateVerificationError
	var opErr *net.OpError
	switch {
	case errors.As(err, &dnsErr):
		return "dns"
	case errors.As(err, &certErr):
		return "tls"
	case errors.As(err, &opErr) && opErr.Op == "dial":
		return "connect"
	default:
		return "other"
	}
}
