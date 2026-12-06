// Package sampling shows the head sampling decision the OpenTelemetry Go SDK makes, with the
// standard library only, so each service's choice can be checked against the others.
//
// TraceIDRatio is sdk/trace.TraceIDRatioBased (go.opentelemetry.io/otel/sdk v1.48.0): the last 8
// bytes of the trace ID, big-endian, shifted right by one, compared with fraction * 2^63. Because
// the test reads only the trace ID, two services with the same fraction always agree.
//
// ParentBased is sdk/trace.ParentBased with its default delegates: a span with a sampled parent
// is sampled, a span with an unsampled parent is not, and only a root span asks the root
// sampler. In a real service, configure the SDK instead:
//
//	sdktrace.NewTracerProvider(
//		sdktrace.WithSampler(sdktrace.ParentBased(sdktrace.TraceIDRatioBased(0.1))),
//		sdktrace.WithBatcher(exporter),
//	)
package sampling

import "encoding/binary"

// Sampler decides whether a new span is recorded and exported.
type Sampler interface {
	// ShouldSample gets the trace ID and, for a span with a parent, the parent's sampled flag.
	ShouldSample(traceID [16]byte, parent *bool) bool
}

// TraceIDRatio keeps a fraction of traces, chosen by trace ID.
type TraceIDRatio struct{ upperBound uint64 }

// NewTraceIDRatio returns a sampler that keeps fraction of trace IDs; 1 or more keeps all.
func NewTraceIDRatio(fraction float64) Sampler {
	if fraction >= 1 {
		return Always{}
	}
	if fraction <= 0 {
		return Never{}
	}
	return TraceIDRatio{upperBound: uint64(fraction * (1 << 63))}
}

func (s TraceIDRatio) ShouldSample(traceID [16]byte, _ *bool) bool {
	return binary.BigEndian.Uint64(traceID[8:16])>>1 < s.upperBound
}

// Always samples every span, whatever its parent decided.
type Always struct{}

func (Always) ShouldSample([16]byte, *bool) bool { return true }

// Never samples nothing.
type Never struct{}

func (Never) ShouldSample([16]byte, *bool) bool { return false }

// ParentBased follows the parent's sampled flag and asks Root only for root spans.
type ParentBased struct{ Root Sampler }

func (s ParentBased) ShouldSample(traceID [16]byte, parent *bool) bool {
	if parent != nil {
		return *parent
	}
	return s.Root.ShouldSample(traceID, nil)
}

// Hop is one service on a request's path and the sampler it runs.
type Hop struct {
	Service string
	Sampler Sampler
}

// Recorded walks one request through hops (the first is the root) and returns which services
// record spans. Each hop passes its own decision on as the sampled flag, as traceparent does.
func Recorded(traceID [16]byte, hops []Hop) map[string]bool {
	out := make(map[string]bool, len(hops))
	var parent *bool
	for _, hop := range hops {
		sampled := hop.Sampler.ShouldSample(traceID, parent)
		out[hop.Service] = sampled
		parent = &sampled
	}
	return out
}
