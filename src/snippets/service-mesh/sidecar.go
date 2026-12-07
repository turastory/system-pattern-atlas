// Package servicemesh is a tiny outbound sidecar: the app sends plain HTTP to it on localhost,
// and it forwards each request to the upstream with a timeout for the whole request, a timeout
// per attempt and retries on a 5xx or a failed attempt. Envoy's route timeout, per_try_timeout
// and retry_policy (retry_on 5xx, num_retries) do the same, with mTLS and metrics on top.
//
// The app's code does not change when the policy does: only the sidecar's settings do. That is
// also the trap: if the app keeps its own retries, both layers retry and a failing upstream
// receives (1 + app retries) * (1 + sidecar retries) attempts per call.
package servicemesh

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"sync/atomic"
	"time"
)

type Sidecar struct {
	Upstream      string // e.g. "http://back:15443"
	Client        *http.Client
	Timeout       time.Duration // the whole request, retries included
	PerTryTimeout time.Duration
	NumRetries    int

	// Counters, like Envoy's upstream_rq_total, upstream_rq_retry and upstream_rq_retry_success.
	Total, Retries, RetrySuccess atomic.Int64
}

func (s *Sidecar) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	ctx, cancel := context.WithTimeout(r.Context(), s.Timeout)
	defer cancel()
	for attempt := 0; ; attempt++ {
		if attempt > 0 {
			s.Retries.Add(1)
		}
		resp, err := s.try(ctx, r, body)
		retryable := err != nil || resp.StatusCode >= 500
		if !retryable || attempt == s.NumRetries || ctx.Err() != nil {
			if err != nil {
				status := http.StatusBadGateway
				if errors.Is(err, context.DeadlineExceeded) {
					status = http.StatusGatewayTimeout
				}
				http.Error(w, err.Error(), status)
				return
			}
			if attempt > 0 && !retryable {
				s.RetrySuccess.Add(1)
			}
			defer resp.Body.Close()
			for k, v := range resp.Header {
				w.Header()[k] = v
			}
			w.WriteHeader(resp.StatusCode)
			io.Copy(w, resp.Body)
			return
		}
		if resp != nil {
			resp.Body.Close()
		}
	}
}

// try sends one attempt with its own timeout. The response body is read inside the attempt, so
// the per-try timeout covers it.
func (s *Sidecar) try(ctx context.Context, r *http.Request, body []byte) (*http.Response, error) {
	s.Total.Add(1)
	tryCtx, cancel := context.WithTimeout(ctx, s.PerTryTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(tryCtx, r.Method, s.Upstream+r.URL.RequestURI(), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header = r.Header.Clone()
	resp, err := s.Client.Do(req)
	if err != nil {
		return nil, err
	}
	data, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	if err != nil {
		return nil, err
	}
	resp.Body = io.NopCloser(bytes.NewReader(data))
	return resp, nil
}
