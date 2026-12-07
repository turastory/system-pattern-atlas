package postmortem

import (
	"errors"
	"reflect"
	"testing"
	"time"
)

var day0 = time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC)

func week(n float64) time.Time { return day0.Add(time.Duration(n * 7 * 24 * float64(time.Hour))) }

func items() []Item {
	return []Item{
		{ID: "A1", Title: "Integration test for pricing_v2 before the flag can be enabled", Kind: "prevent", Priority: "P0", Owner: "pricing-team", Bug: "LAB-101", Opened: day0},
		{ID: "A2", Title: "Push config to one instance first", Kind: "mitigate", Priority: "P1", Owner: "config-tooling", Bug: "LAB-102", Opened: day0},
		{ID: "A3", Title: "Fast page on 5xx share", Kind: "detect", Priority: "P1", Owner: "orders-sre", Bug: "LAB-103", Opened: day0},
		{ID: "A4", Title: "One-command config rollback in the runbook", Kind: "mitigate", Priority: "P2", Owner: "orders-sre", Bug: "LAB-104", Opened: day0},
	}
}

func TestAddRefusesUntrackedItems(t *testing.T) {
	tr := NewTracker()
	err := tr.Add(Item{ID: "B1", Title: "Improve alerting", Priority: "P2"})
	if !errors.Is(err, ErrUntracked) {
		t.Fatalf("got %v", err)
	}
}

func TestReportCountsAndOverdue(t *testing.T) {
	tr := NewTracker()
	for _, item := range items() {
		if err := tr.Add(item); err != nil {
			t.Fatal(err)
		}
	}
	// Worked by priority at one person-week a week: A1 after 2 weeks, A2 after 5, A3 after 6.
	for id, w := range map[string]float64{"A1": 2, "A2": 5, "A3": 6} {
		if err := tr.Close(id, week(w)); err != nil {
			t.Fatal(err)
		}
	}
	if got := tr.Report(week(1)); got.Open != 4 || got.Closed != 0 || len(got.Overdue) != 0 {
		t.Fatalf("week 1: %+v", got)
	}
	// At week 4 A1 is closed, A2 and A3 (P1, 30 days) are overdue.
	if got := tr.Report(week(4.5)); got.Closed != 1 || !reflect.DeepEqual(got.Overdue, []string{"A2", "A3"}) {
		t.Fatalf("week 4.5: %+v", got)
	}
	if got := tr.Report(week(6)); got.Open != 1 || got.Closed != 3 {
		t.Fatalf("week 6: %+v", got)
	}
}

func TestCheckUserFacing(t *testing.T) {
	if err := CheckUserFacing(items()); err != nil {
		t.Fatal(err)
	}
	if err := CheckUserFacing([]Item{{ID: "B1", Priority: "P2"}, {ID: "B2", Priority: "P2"}}); err == nil {
		t.Fatal("two P2 items passed")
	}
}
