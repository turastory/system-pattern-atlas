package rtorpo

import (
	"testing"
	"time"
)

var t0 = time.Date(2026, 12, 6, 0, 0, 0, 0, time.UTC)

func at(ms int) time.Time { return t0.Add(time.Duration(ms) * time.Millisecond) }

func writes(ms ...int) []AckedWrite {
	out := make([]AckedWrite, len(ms))
	for i, m := range ms {
		out[i] = AckedWrite{ID: int64(i + 1), AckedAt: at(m)}
	}
	return out
}

func TestMeasureCountsDowntimeAndNoLoss(t *testing.T) {
	m := Measure(Recovery{
		FailedAt:       at(1000),
		ServingAgainAt: at(4500),
		Acked:          writes(100, 200),
		Recovered:      map[int64]bool{1: true, 2: true},
	})
	if m.RTO != 3500*time.Millisecond || m.LostWrites != 0 || m.RPO != 0 {
		t.Fatalf("got %+v", m)
	}
}

func TestMeasureTurnsLostWritesIntoTime(t *testing.T) {
	m := Measure(Recovery{
		FailedAt:  at(1000),
		Acked:     writes(100, 300, 600, 800, 950, 1200),
		Recovered: map[int64]bool{1: true, 2: true},
	})
	if m.LostWrites != 3 || m.RPO != 700*time.Millisecond || m.RTO != -1 {
		t.Fatalf("got %+v", m)
	}
}

func TestMeasureCountsFromTheFirstLostWriteWhenNothingSurvived(t *testing.T) {
	m := Measure(Recovery{FailedAt: at(1000), ServingAgainAt: at(2000), Acked: writes(400), Recovered: map[int64]bool{}})
	if m.LostWrites != 1 || m.RPO != 600*time.Millisecond {
		t.Fatalf("got %+v", m)
	}
}

func TestMeetsChecksEachObjective(t *testing.T) {
	o := Objectives{RTO: time.Minute, RPO: time.Second}
	rto, rpo := o.Meets(Measured{RTO: 5 * time.Second, LostWrites: 40, RPO: 8 * time.Second})
	if !rto || rpo {
		t.Fatalf("got rto=%v rpo=%v", rto, rpo)
	}
	if rto, _ := o.Meets(Measured{RTO: -1}); rto {
		t.Fatal("a recovery that never served again cannot meet the RTO")
	}
}

func TestWorstCases(t *testing.T) {
	if WorstCaseRPOForBackups(24*time.Hour) != 24*time.Hour || WorstCaseRPOForArchive(time.Minute) != time.Minute {
		t.Fatal("worst cases")
	}
}
