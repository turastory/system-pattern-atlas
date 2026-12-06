// Package tracing shows what a W3C Trace Context propagator does on each hop, with the standard
// library only: read traceparent from the incoming request, give the server span a new span ID in
// the same trace, and send traceparent with that span as the parent on every outgoing call.
//
// In a real service the OpenTelemetry SDK does this (propagation.TraceContext with an
// instrumented HTTP handler and client); the header format is the same.
//
// traceparent (W3C Trace Context Level 1, version 00):
//
//	00-<trace-id: 32 hex>-<parent-id: 16 hex>-<trace-flags: 2 hex>
//
// The low bit of trace-flags is "sampled". An all-zero trace-id or parent-id is invalid; a
// receiver that cannot parse the header starts a new trace.
package tracing

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"strings"
)

// SpanContext is the part of a span that crosses process boundaries.
type SpanContext struct {
	TraceID   [16]byte
	SpanID    [8]byte
	IsSampled bool
}

var errInvalid = errors.New("invalid traceparent")

// ParseTraceparent reads a version 00 header.
func ParseTraceparent(value string) (SpanContext, error) {
	parts := strings.Split(strings.TrimSpace(value), "-")
	if len(parts) != 4 || parts[0] != "00" || len(parts[1]) != 32 || len(parts[2]) != 16 ||
		len(parts[3]) != 2 {
		return SpanContext{}, errInvalid
	}
	for _, p := range parts {
		if strings.ToLower(p) != p {
			return SpanContext{}, errInvalid
		}
	}
	var sc SpanContext
	flags := make([]byte, 1)
	if _, err := hex.Decode(sc.TraceID[:], []byte(parts[1])); err != nil {
		return SpanContext{}, errInvalid
	}
	if _, err := hex.Decode(sc.SpanID[:], []byte(parts[2])); err != nil {
		return SpanContext{}, errInvalid
	}
	if _, err := hex.Decode(flags, []byte(parts[3])); err != nil {
		return SpanContext{}, errInvalid
	}
	if sc.TraceID == [16]byte{} || sc.SpanID == [8]byte{} {
		return SpanContext{}, errInvalid
	}
	sc.IsSampled = flags[0]&1 == 1
	return sc, nil
}

// Traceparent writes the header with this span as the parent.
func (sc SpanContext) Traceparent() string {
	flags := 0
	if sc.IsSampled {
		flags = 1
	}
	return fmt.Sprintf("00-%s-%s-%02x", hex.EncodeToString(sc.TraceID[:]),
		hex.EncodeToString(sc.SpanID[:]), flags)
}

func newSpanID() [8]byte {
	var id [8]byte
	_, _ = rand.Read(id[:])
	return id
}

// Child is a new span in the same trace; its parent is sc.
func (sc SpanContext) Child() SpanContext {
	return SpanContext{TraceID: sc.TraceID, SpanID: newSpanID(), IsSampled: sc.IsSampled}
}

// NewRoot starts a new trace.
func NewRoot(isSampled bool) SpanContext {
	var sc SpanContext
	_, _ = rand.Read(sc.TraceID[:])
	sc.SpanID = newSpanID()
	sc.IsSampled = isSampled
	return sc
}

type ctxKey struct{}

// Span is the server span's context and its parent's span ID (zero for a root span).
type Span struct {
	SpanContext
	ParentID [8]byte
}

// FromContext returns the span Middleware stored for this request.
func FromContext(ctx context.Context) (Span, bool) {
	span, ok := ctx.Value(ctxKey{}).(Span)
	return span, ok
}

// Middleware gives every request a server span: a child of the incoming traceparent when it
// parses, otherwise the root of a new trace.
func Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var span Span
		if parent, err := ParseTraceparent(r.Header.Get("traceparent")); err == nil {
			span = Span{SpanContext: parent.Child(), ParentID: parent.SpanID}
		} else {
			span = Span{SpanContext: NewRoot(true)}
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, span)))
	})
}

// Inject sets traceparent on an outgoing request so the next service joins the same trace.
// A client span would sit between the two; here the server span is the parent.
func Inject(ctx context.Context, req *http.Request) {
	if span, ok := FromContext(ctx); ok {
		req.Header.Set("traceparent", span.Traceparent())
	}
}
