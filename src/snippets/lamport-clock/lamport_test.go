package lamport

import (
	"slices"
	"testing"
)

func TestReceiveJumpsPastMessage(t *testing.T) {
	p1, p2 := New("P1"), New("P2")
	p1.Tick()
	sent := p1.Tick()
	p2.Tick()
	if got := p2.Receive(sent); got != (Timestamp{Counter: 3, Process: "P2"}) {
		t.Fatalf("receive = %+v, want P2:3", got)
	}
}

func TestReceiveKeepsLargerOwnCounter(t *testing.T) {
	p1, p2 := New("P1"), New("P2")
	sent := p1.Tick()
	for range 5 {
		p2.Tick()
	}
	if got := p2.Receive(sent).Counter; got != 6 {
		t.Fatalf("receive counter = %d, want 6", got)
	}
}

func TestTotalOrderBreaksTiesByProcess(t *testing.T) {
	stamps := []Timestamp{{2, "P1"}, {1, "P3"}, {1, "P1"}}
	slices.SortFunc(stamps, Compare)
	want := []Timestamp{{1, "P1"}, {1, "P3"}, {2, "P1"}}
	if !slices.Equal(stamps, want) {
		t.Fatalf("sorted = %v, want %v", stamps, want)
	}
}
