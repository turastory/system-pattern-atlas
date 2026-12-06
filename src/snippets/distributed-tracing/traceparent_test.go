package tracing

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestParseTheSpecExample(t *testing.T) {
	// The example header in W3C Trace Context Level 1, section 3.2.3.
	value := "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"
	sc, err := ParseTraceparent(value)
	if err != nil {
		t.Fatal(err)
	}
	if !sc.IsSampled {
		t.Error("flags 01 should be sampled")
	}
	if got := sc.Traceparent(); got != value {
		t.Errorf("round trip = %s", got)
	}
}

func TestRejectInvalidHeaders(t *testing.T) {
	for _, value := range []string{
		"",
		"00-00000000000000000000000000000000-00f067aa0ba902b7-01",
		"00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01",
		"00-4BF92F3577B34DA6A3CE929D0E0E4736-00f067aa0ba902b7-01",
		"00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7",
		"ff-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
	} {
		if _, err := ParseTraceparent(value); err == nil {
			t.Errorf("accepted %q", value)
		}
	}
}

// chain starts gateway, orders and payments; orders forwards traceparent only when propagate is
// true. It returns the trace ID each service saw for one request.
func chain(t *testing.T, propagate bool) map[string][16]byte {
	t.Helper()
	seen := map[string][16]byte{}
	record := func(name string, r *http.Request) {
		span, _ := FromContext(r.Context())
		seen[name] = span.TraceID
	}
	call := func(ctx context.Context, url string, inject bool) {
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if inject {
			Inject(ctx, req)
		}
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_, _ = io.Copy(io.Discard, res.Body)
		res.Body.Close()
	}
	payments := httptest.NewServer(Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		record("payments", r)
	})))
	defer payments.Close()
	orders := httptest.NewServer(Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		record("orders", r)
		call(r.Context(), payments.URL, propagate)
	})))
	defer orders.Close()
	gateway := httptest.NewServer(Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		record("gateway", r)
		call(r.Context(), orders.URL, true)
	})))
	defer gateway.Close()
	call(context.Background(), gateway.URL, false)
	return seen
}

func TestPropagatedRequestStaysInOneTrace(t *testing.T) {
	seen := chain(t, true)
	if seen["gateway"] != seen["orders"] || seen["orders"] != seen["payments"] {
		t.Errorf("trace IDs differ: %x", seen)
	}
}

func TestDroppedHeaderStartsASecondTrace(t *testing.T) {
	seen := chain(t, false)
	if seen["gateway"] != seen["orders"] {
		t.Error("gateway and orders should share a trace")
	}
	if seen["payments"] == seen["orders"] {
		t.Error("payments should start a new trace when orders drops traceparent")
	}
}

func TestChildKeepsTraceAndSampledFlag(t *testing.T) {
	parent := NewRoot(false)
	child := parent.Child()
	if child.TraceID != parent.TraceID || child.SpanID == parent.SpanID || child.IsSampled {
		t.Errorf("child = %+v", child)
	}
	if !strings.HasSuffix(child.Traceparent(), "-00") {
		t.Errorf("unsampled header = %s", child.Traceparent())
	}
}
