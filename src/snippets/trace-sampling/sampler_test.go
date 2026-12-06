package sampling

import (
	"encoding/binary"
	"testing"
)

// traceIDs returns n trace IDs whose low 8 bytes spread evenly over the range.
func traceIDs(n int) [][16]byte {
	ids := make([][16]byte, n)
	step := ^uint64(0) / uint64(n)
	for i := range ids {
		binary.BigEndian.PutUint64(ids[i][8:], uint64(i)*step)
		ids[i][0] = 0x4b
	}
	return ids
}

func TestRatioKeepsTheFraction(t *testing.T) {
	kept := 0
	s := NewTraceIDRatio(0.1)
	for _, id := range traceIDs(10000) {
		if s.ShouldSample(id, nil) {
			kept++
		}
	}
	if kept < 999 || kept > 1001 {
		t.Errorf("kept %d of 10000, want about 1000", kept)
	}
}

func TestParentBasedServicesNeverLeavePartialTraces(t *testing.T) {
	hops := []Hop{
		{"gateway", ParentBased{Root: NewTraceIDRatio(0.1)}},
		{"orders", ParentBased{Root: Always{}}},
		{"payments", ParentBased{Root: Always{}}},
	}
	for _, id := range traceIDs(2000) {
		got := Recorded(id, hops)
		if got["orders"] != got["gateway"] || got["payments"] != got["gateway"] {
			t.Fatalf("partial trace: %v", got)
		}
	}
}

func TestAlwaysSampleDownstreamRecordsOrphans(t *testing.T) {
	hops := []Hop{
		{"gateway", ParentBased{Root: NewTraceIDRatio(0.1)}},
		{"orders", Always{}},
		{"payments", Always{}},
	}
	partial := 0
	for _, id := range traceIDs(2000) {
		got := Recorded(id, hops)
		if !got["gateway"] && got["orders"] {
			partial++
		}
	}
	// 90% of requests: gateway dropped the trace, orders and payments recorded it anyway.
	if partial < 1799 || partial > 1801 {
		t.Errorf("partial traces = %d, want about 1800", partial)
	}
}

func TestSameRatioAgreesAcrossServices(t *testing.T) {
	a, b := NewTraceIDRatio(0.25), NewTraceIDRatio(0.25)
	for _, id := range traceIDs(4000) {
		if a.ShouldSample(id, nil) != b.ShouldSample(id, nil) {
			t.Fatal("two services disagreed on one trace ID")
		}
	}
}
