package gossip

import (
	"testing"
	"time"
)

func TestSuspectBeatsAliveAndDeadBeatsSuspect(t *testing.T) {
	m := NewMembership("a")
	for _, u := range []Update{{"b", Alive, 1}, {"b", Suspect, 1}} {
		if _, ok := m.Apply(u); !ok {
			t.Fatalf("%v not applied", u)
		}
	}
	if _, ok := m.Apply(Update{"b", Alive, 1}); ok {
		t.Fatal("alive at the same incarnation cleared a suspicion")
	}
	if _, ok := m.Apply(Update{"b", Dead, 1}); !ok {
		t.Fatal("dead not applied")
	}
	if s, _ := m.StateOf("b"); s != Dead {
		t.Fatalf("state %v", s)
	}
	if _, ok := m.Apply(Update{"b", Alive, 2}); !ok {
		t.Fatal("a higher incarnation did not bring b back")
	}
}

func TestRefutesASuspicionAboutItself(t *testing.T) {
	m := NewMembership("a")
	got, ok := m.Apply(Update{"a", Suspect, 0})
	if !ok || got != (Update{"a", Alive, 1}) {
		t.Fatalf("refutation %v %v", got, ok)
	}
	if _, ok := m.Apply(Update{"a", Suspect, 0}); ok {
		t.Fatal("refuted an old suspicion twice")
	}
	if _, known := m.StateOf("c"); known {
		t.Fatal("unknown member reported")
	}
}

func TestMemberlistFormulas(t *testing.T) {
	if got := SuspicionTimeout(4, 8, time.Second); got != 4*time.Second {
		t.Fatalf("n=8: %v", got)
	}
	if got := SuspicionTimeout(4, 128, time.Second); got < 8420*time.Millisecond || got > 8440*time.Millisecond {
		t.Fatalf("n=128: %v", got)
	}
	if got := RetransmitLimit(4, 128); got != 12 {
		t.Fatalf("retransmits: %v", got)
	}
}
