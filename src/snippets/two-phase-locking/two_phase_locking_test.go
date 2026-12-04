package twophaselocking

import (
	"errors"
	"slices"
	"testing"
)

func TestSharedLocksCoexistAndBlockExclusive(t *testing.T) {
	table := NewTable()
	for _, tx := range []string{"T1", "T2"} {
		if blockers, err := table.Request(tx, "x", Shared); err != nil || blockers != nil {
			t.Fatalf("%s S on x: blockers=%v err=%v", tx, blockers, err)
		}
	}
	blockers, err := table.Request("T1", "x", Exclusive)
	if err != nil || !slices.Equal(blockers, []string{"T2"}) {
		t.Fatalf("T1 X on x: blockers=%v err=%v, want [T2]", blockers, err)
	}
}

// Both read x, then both ask for X: the waits-for graph has the cycle T2 -> T1 -> T2, the
// deadlock MySQL 8.4.13 reported with ERROR 1213 in research/verify/two-phase-locking.
func TestDeadlockFromTwoSharedLocks(t *testing.T) {
	table := NewTable()
	table.Request("T1", "x", Shared)
	table.Request("T2", "x", Shared)
	b1, _ := table.Request("T1", "x", Exclusive)
	b2, _ := table.Request("T2", "x", Exclusive)
	cycle := FindCycle(map[string][]string{"T1": b1, "T2": b2}, "T2")
	if !slices.Equal(cycle, []string{"T2", "T1"}) {
		t.Fatalf("cycle = %v, want [T2 T1]", cycle)
	}
	table.ReleaseAll("T2")
	if blockers, _ := table.Request("T1", "x", Exclusive); blockers != nil {
		t.Fatalf("T1 still blocked by %v after T2 rolled back", blockers)
	}
	if mode, ok := table.Holds("T1", "x"); !ok || mode != Exclusive {
		t.Fatalf("T1 holds %c, want X", mode)
	}
}

func TestTwoPhaseRule(t *testing.T) {
	table := NewTable()
	table.Request("T1", "x", Exclusive)
	table.ReleaseAll("T1")
	_, err := table.Request("T1", "y", Shared)
	var rule ErrTwoPhaseRule
	if !errors.As(err, &rule) || rule.Item != "y" {
		t.Fatalf("err = %v, want ErrTwoPhaseRule for y", err)
	}
}

func TestNoCycleWhenOnlyOneWaits(t *testing.T) {
	if cycle := FindCycle(map[string][]string{"T2": {"T1"}}, "T2"); cycle != nil {
		t.Fatalf("cycle = %v, want nil", cycle)
	}
}
