package timeout

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

var cfg = Config{
	ConnectTimeout: 250 * time.Millisecond,
	Timeout:        400 * time.Millisecond,
	PerTryTimeout:  60 * time.Millisecond,
	NumRetries:     2,
	BaseInterval:   time.Millisecond,
	MaxInterval:    10 * time.Millisecond,
}

// slowServer answers after delays[n] on the n-th request (the last delay repeats),
// or stops when the client gives up.
func slowServer(t *testing.T, delays ...time.Duration) (*httptest.Server, *atomic.Int32) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := int(calls.Add(1)) - 1
		delay := delays[min(n, len(delays)-1)]
		select {
		case <-time.After(delay):
			w.Write([]byte("ok"))
		case <-r.Context().Done():
		}
	}))
	t.Cleanup(srv.Close)
	return srv, &calls
}

func TestRetriesAfterPerTryTimeout(t *testing.T) {
	srv, calls := slowServer(t, time.Second, 5*time.Millisecond)
	status, body, err := Get(context.Background(), NewClient(cfg), srv.URL, cfg)
	if err != nil || status != 200 || string(body) != "ok" {
		t.Fatalf("got %d %q %v, want 200 ok", status, body, err)
	}
	if calls.Load() != 2 {
		t.Fatalf("calls = %d, want 2", calls.Load())
	}
}

func TestOverallTimeoutStopsRetries(t *testing.T) {
	srv, calls := slowServer(t, time.Second)
	c := cfg
	c.Timeout = 150 * time.Millisecond
	c.NumRetries = 10
	start := time.Now()
	_, _, err := Get(context.Background(), NewClient(c), srv.URL, c)
	if !errors.Is(err, ErrTimeout) {
		t.Fatalf("err = %v, want ErrTimeout", err)
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("took %v, want about 150ms", elapsed)
	}
	if n := calls.Load(); n > 3 {
		t.Fatalf("calls = %d, want at most 3 within 150ms at 60ms per try", n)
	}
}

func TestGivesUpAfterNumRetries(t *testing.T) {
	srv, calls := slowServer(t, time.Second)
	c := cfg
	c.Timeout = 5 * time.Second
	_, _, err := Get(context.Background(), NewClient(c), srv.URL, c)
	if !errors.Is(err, context.DeadlineExceeded) || errors.Is(err, ErrTimeout) {
		t.Fatalf("err = %v, want a per-try deadline, not the overall timeout", err)
	}
	if calls.Load() != 3 {
		t.Fatalf("calls = %d, want 1 + NumRetries", calls.Load())
	}
}

func TestRetriesFailedConnections(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	ln.Close() // nothing listens: every dial is refused
	_, _, err = Get(context.Background(), NewClient(cfg), "http://"+addr, cfg)
	var opErr *net.OpError
	if !errors.As(err, &opErr) || opErr.Op != "dial" {
		t.Fatalf("err = %v, want a dial error after retries", err)
	}
}

func TestNewClientSetsConnectTimeouts(t *testing.T) {
	tr := NewClient(cfg).Transport.(*http.Transport)
	if tr.TLSHandshakeTimeout != cfg.ConnectTimeout || tr.DialContext == nil {
		t.Fatalf("transport = %+v, want connect limits", tr)
	}
}
