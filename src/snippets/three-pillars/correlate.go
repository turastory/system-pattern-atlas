// Package threepillars puts one trace ID on all three signals of a request: the W3C traceparent
// header that carries it between services, every log line written while serving the request, and
// the exemplar attached to the request's histogram observation.
//
// With the ID in all three, a slow bucket on a dashboard leads to one trace, and the trace's ID
// finds the log lines of every service it passed through. The recorded three-pillars runs on this
// page logged and attached exemplars through this code; spans came from the OpenTelemetry SDK.
package threepillars

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
)

// Trace is the part of a span context that travels with a request.
type Trace struct {
	TraceID string // 32 lowercase hex digits
	SpanID  string // 16 lowercase hex digits
	Sampled bool
}

var traceparent = regexp.MustCompile(`^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$`)

// ErrTraceparent means the header is missing, malformed or uses all-zero IDs.
var ErrTraceparent = errors.New("invalid traceparent")

// ParseTraceparent reads a version 00 traceparent header: 00-<trace-id>-<parent-id>-<flags>.
func ParseTraceparent(h string) (Trace, error) {
	m := traceparent.FindStringSubmatch(h)
	if m == nil || m[1] == "00000000000000000000000000000000" || m[2] == "0000000000000000" {
		return Trace{}, ErrTraceparent
	}
	var flags byte
	if _, err := fmt.Sscanf(m[3], "%02x", &flags); err != nil {
		return Trace{}, ErrTraceparent
	}
	return Trace{TraceID: m[1], SpanID: m[2], Sampled: flags&1 == 1}, nil
}

// Traceparent formats t as a version 00 header value.
func (t Trace) Traceparent() string {
	flags := "00"
	if t.Sampled {
		flags = "01"
	}
	return "00-" + t.TraceID + "-" + t.SpanID + "-" + flags
}

type ctxKey struct{}

// ContextWithTrace returns ctx carrying t.
func ContextWithTrace(ctx context.Context, t Trace) context.Context {
	return context.WithValue(ctx, ctxKey{}, t)
}

// TraceFrom returns the trace ctx carries.
func TraceFrom(ctx context.Context) (Trace, bool) {
	t, ok := ctx.Value(ctxKey{}).(Trace)
	return t, ok
}

// LogHandler adds trace_id and span_id from the context to every record it handles. Log with the
// *Context methods (InfoContext, LogAttrs) so the handler sees the request's context.
type LogHandler struct{ slog.Handler }

// Handle adds the IDs, then passes the record on.
func (h LogHandler) Handle(ctx context.Context, r slog.Record) error {
	if t, ok := TraceFrom(ctx); ok {
		r.AddAttrs(slog.String("trace_id", t.TraceID), slog.String("span_id", t.SpanID))
	}
	return h.Handler.Handle(ctx, r)
}

// WithAttrs keeps the wrapper around the derived handler.
func (h LogHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return LogHandler{h.Handler.WithAttrs(attrs)}
}

// WithGroup keeps the wrapper around the derived handler.
func (h LogHandler) WithGroup(name string) slog.Handler {
	return LogHandler{h.Handler.WithGroup(name)}
}

// ExemplarLabels are the labels to attach to a histogram observation, such as client_golang's
// ObserveWithExemplar, for a sampled trace; nil otherwise, since an exemplar should point to a
// trace that was kept. OpenMetrics limits an exemplar's label names and values to 128 characters
// together; trace_id and 32 hex digits use 40.
func ExemplarLabels(ctx context.Context) map[string]string {
	t, ok := TraceFrom(ctx)
	if !ok || !t.Sampled {
		return nil
	}
	return map[string]string{"trace_id": t.TraceID}
}
