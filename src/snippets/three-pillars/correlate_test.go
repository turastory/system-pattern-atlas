package threepillars

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"testing"
)

const header = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"

func TestParseTraceparentRoundTrips(t *testing.T) {
	tr, err := ParseTraceparent(header)
	if err != nil {
		t.Fatal(err)
	}
	if tr.TraceID != "4bf92f3577b34da6a3ce929d0e0e4736" || tr.SpanID != "00f067aa0ba902b7" || !tr.Sampled {
		t.Fatalf("trace = %+v", tr)
	}
	if got := tr.Traceparent(); got != header {
		t.Fatalf("Traceparent() = %s", got)
	}
}

func TestParseTraceparentRejectsBadHeaders(t *testing.T) {
	for _, h := range []string{
		"",
		"01-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
		"00-00000000000000000000000000000000-00f067aa0ba902b7-01",
		"00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01",
		"00-4BF92F3577B34DA6A3CE929D0E0E4736-00f067aa0ba902b7-01",
	} {
		if _, err := ParseTraceparent(h); err == nil {
			t.Errorf("accepted %q", h)
		}
	}
}

func TestLogHandlerAddsTheTraceToEveryLine(t *testing.T) {
	var buf bytes.Buffer
	logger := slog.New(LogHandler{slog.NewJSONHandler(&buf, nil)}).With("service", "shop")
	tr, _ := ParseTraceparent(header)
	logger.InfoContext(ContextWithTrace(context.Background(), tr), "request", "status", 504)

	var line map[string]any
	if err := json.Unmarshal(buf.Bytes(), &line); err != nil {
		t.Fatal(err)
	}
	if line["trace_id"] != tr.TraceID || line["span_id"] != tr.SpanID || line["service"] != "shop" {
		t.Fatalf("line = %v", line)
	}
}

func TestExemplarLabelsOnlyForSampledTraces(t *testing.T) {
	tr, _ := ParseTraceparent(header)
	labels := ExemplarLabels(ContextWithTrace(context.Background(), tr))
	if labels["trace_id"] != tr.TraceID {
		t.Fatalf("labels = %v", labels)
	}
	if n := len("trace_id") + len(tr.TraceID); n > 128 {
		t.Fatalf("exemplar labels use %d characters", n)
	}
	tr.Sampled = false
	if ExemplarLabels(ContextWithTrace(context.Background(), tr)) != nil {
		t.Fatal("exemplar for an unsampled trace")
	}
	if ExemplarLabels(context.Background()) != nil {
		t.Fatal("exemplar without a trace")
	}
}
