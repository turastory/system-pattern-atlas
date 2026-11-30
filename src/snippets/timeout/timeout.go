// Package timeout gives a net/http client the same budget as the Envoy example:
//   - ConnectTimeout bounds TCP connect (net.Dialer.Timeout) and the TLS handshake
//     (Transport.TLSHandshakeTimeout) of a new connection. A reused connection skips both.
//   - PerTryTimeout bounds each attempt, from dialing to reading the whole body, with a
//     context deadline. Unlike Envoy's per_try_timeout, it also covers connecting.
//   - Timeout bounds the whole call, every retry and backoff included. Once it passes,
//     the call fails without another retry.
//   - An attempt cut by PerTryTimeout or failing to connect is retried up to NumRetries times
//     after a jittered backoff (random in [0, interval), interval doubling up to MaxInterval,
//     as in Envoy). Other errors and every HTTP response are returned as they are.
//
// http.DefaultClient and http.Get set no overall timeout; always build your own client.
package timeout

import (
	"context"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net"
	"net/http"
	"time"
)

type Config struct {
	ConnectTimeout time.Duration // Envoy cluster connect_timeout
	Timeout        time.Duration // route timeout: the whole call
	PerTryTimeout  time.Duration // retry_policy.per_try_timeout
	NumRetries     int           // retry_policy.num_retries
	BaseInterval   time.Duration // retry_back_off.base_interval
	MaxInterval    time.Duration // retry_back_off.max_interval
}

// ErrTimeout wraps the error of a call that ran out of its overall Timeout.
var ErrTimeout = errors.New("timeout: call exceeded its overall timeout")

// NewClient returns a client whose new connections give up after cfg.ConnectTimeout.
// Per-try and overall limits come from contexts in Get, so Client.Timeout stays unset.
func NewClient(cfg Config) *http.Client {
	dialer := &net.Dialer{Timeout: cfg.ConnectTimeout, KeepAlive: 30 * time.Second}
	return &http.Client{Transport: &http.Transport{
		DialContext:         dialer.DialContext,
		TLSHandshakeTimeout: cfg.ConnectTimeout,
		MaxIdleConnsPerHost: 16,
		IdleConnTimeout:     90 * time.Second,
	}}
}

// Get fetches url within cfg's budget and returns the status code and body.
func Get(ctx context.Context, client *http.Client, url string, cfg Config) (int, []byte, error) {
	ctx, cancel := context.WithTimeout(ctx, cfg.Timeout)
	defer cancel()
	interval := cfg.BaseInterval
	for retry := 0; ; retry++ {
		status, body, err := attempt(ctx, client, url, cfg.PerTryTimeout)
		if err == nil {
			return status, body, nil
		}
		if ctx.Err() != nil {
			return 0, nil, fmt.Errorf("%w: %w", ErrTimeout, err)
		}
		if !retryable(err) || retry >= cfg.NumRetries {
			return 0, nil, err
		}
		delay := time.Duration(rand.Int64N(int64(interval)))
		interval = min(interval*2, cfg.MaxInterval)
		select {
		case <-time.After(delay):
		case <-ctx.Done():
			return 0, nil, fmt.Errorf("%w: %w", ErrTimeout, err)
		}
	}
}

func attempt(ctx context.Context, client *http.Client, url string, perTry time.Duration) (int, []byte, error) {
	ctx, cancel := context.WithTimeout(ctx, perTry)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return 0, nil, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body) // the per-try deadline also bounds reading the body
	if err != nil {
		return 0, nil, err
	}
	return resp.StatusCode, body, nil
}

// retryable reports a per-try deadline or a failed connection attempt.
func retryable(err error) bool {
	var opErr *net.OpError
	return errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &opErr) && opErr.Op == "dial")
}
