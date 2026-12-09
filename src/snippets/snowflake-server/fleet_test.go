package snowflake

import (
	"reflect"
	"testing"
)

func TestSameSeedSameRun(t *testing.T) {
	for _, s := range Strategies {
		if a, b := Run(Base, s), Run(Base, s); !reflect.DeepEqual(a, b) {
			t.Fatalf("%s differs between runs", s)
		}
	}
}

func TestEveryStrategyGetsTheSameEvents(t *testing.T) {
	for _, s := range Strategies {
		r := Run(Base, s)
		if r.Planned+r.Hotfixes != Base.Events || r.Planned != 20 || r.Hotfixes != 28 {
			t.Fatalf("%s: planned=%d hotfixes=%d", s, r.Planned, r.Hotfixes)
		}
	}
}

func TestDriftShrinksFromHandToImmutable(t *testing.T) {
	last := func(s Strategy) Frame { f := Run(Base, s).Frames; return f[len(f)-1] }
	hand, sync, phoenix, immutable := last(Hand), last(Sync), last(Phoenix), last(Immutable)
	if !(hand.Cells > sync.Cells && sync.Cells > phoenix.Cells && phoenix.Cells > immutable.Cells) {
		t.Fatalf("cells: hand=%d sync=%d phoenix=%d immutable=%d", hand.Cells, sync.Cells, phoenix.Cells, immutable.Cells)
	}
	if hand.Distinct != Base.Servers || immutable.Distinct != 1 || immutable.Drifted != 0 {
		t.Fatalf("distinct: hand=%d immutable=%d drifted=%d", hand.Distinct, immutable.Distinct, immutable.Drifted)
	}
}

func TestSyncLeavesOnlyKeysOutsideTheRecipe(t *testing.T) {
	r := Run(Base, Sync)
	f := r.Frames[len(r.Frames)-1] // event 48 is a sync point
	for s, m := range f.Masks {
		if m&(1<<RecipeKeys-1) != 0 {
			t.Fatalf("server %d still differs on a recipe key: %012b", s, m)
		}
	}
}

func TestRebuildByHandReplaysEveryRecordedChange(t *testing.T) {
	hand := Run(Base, Hand).Rebuild
	if hand.IsAutomated || hand.Steps != 20 {
		t.Fatalf("hand rebuild: %+v", hand)
	}
	if imm := Run(Base, Immutable).Rebuild; !imm.IsAutomated || imm.Steps != 1 || sum(imm.Differs) != 0 {
		t.Fatalf("immutable rebuild: %+v", imm)
	}
}

func TestPhoenixRebuildsEveryServerOncePerCycle(t *testing.T) {
	if r := Run(Base, Phoenix); r.Rebuilt != Base.Servers*Base.Events/Base.RebuildEvery {
		t.Fatalf("rebuilt=%d", r.Rebuilt)
	}
	if r := Run(Base, Immutable); r.Rebuilt != Base.Servers*Base.Events {
		t.Fatalf("replaced=%d", r.Rebuilt)
	}
}

func sum(xs []int) int {
	n := 0
	for _, x := range xs {
		n += x
	}
	return n
}
