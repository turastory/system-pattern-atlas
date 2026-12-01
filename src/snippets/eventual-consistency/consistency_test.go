package consistency

import (
	"context"
	"reflect"
	"testing"
)

var (
	v0 = Cell{"v0", 0}
	v1 = Cell{"v1", 1}
	v2 = Cell{"v2", 2}
)

func TestBlockForAndOverlap(t *testing.T) {
	got := []int{BlockFor(Quorum, 1), BlockFor(Quorum, 2), BlockFor(Quorum, 3), BlockFor(Quorum, 4), BlockFor(Quorum, 5)}
	if !reflect.DeepEqual(got, []int{1, 2, 2, 3, 3}) {
		t.Fatalf("quorum sizes = %v", got)
	}
	cases := []struct {
		read, write Level
		want        bool
	}{
		{Quorum, Quorum, true},
		{One, All, true},
		{One, Quorum, false},
		{One, One, false},
	}
	for _, c := range cases {
		if got := Overlaps(c.read, c.write, 3); got != c.want {
			t.Errorf("Overlaps(%s, %s, 3) = %v, want %v", c.read, c.write, got, c.want)
		}
	}
}

func TestLastWriteWins(t *testing.T) {
	r := &Replica{Name: "r1", Cell: v0}
	if !r.Apply(v2) || r.Apply(v1) || r.Cell != v2 {
		t.Fatalf("replica = %+v", r.Cell)
	}
	if got, _ := Reconcile([]Cell{v1, v2, v0}); got != v2 {
		t.Fatalf("Reconcile = %+v", got)
	}
	if _, err := Reconcile(nil); err == nil {
		t.Fatal("Reconcile(nil) should fail")
	}
}

func TestReadRepair(t *testing.T) {
	stale := &Replica{Name: "r2", Cell: v0}
	cell, repaired, _ := ReadReplicas([]*Replica{{Name: "r1", Cell: v1}, stale}, true)
	if cell != v1 || !reflect.DeepEqual(repaired, []string{"r2"}) || stale.Cell != v1 {
		t.Fatalf("blocking: cell %+v repaired %v stale %+v", cell, repaired, stale.Cell)
	}

	stale = &Replica{Name: "r2", Cell: v0}
	cell, repaired, _ = ReadReplicas([]*Replica{{Name: "r1", Cell: v1}, stale}, false)
	if cell != v1 || repaired != nil || stale.Cell != v0 {
		t.Fatalf("none: cell %+v repaired %v stale %+v", cell, repaired, stale.Cell)
	}

	cell, repaired, _ = ReadReplicas([]*Replica{{Name: "r3", Cell: v0}}, true)
	if cell != v0 || repaired != nil {
		t.Fatalf("ONE: cell %+v repaired %v", cell, repaired)
	}
}

func reader(cells map[Level]Cell, calls *[]Level) ReadFunc {
	return func(_ context.Context, level Level) (Cell, error) {
		*calls = append(*calls, level)
		if c, ok := cells[level]; ok {
			return c, nil
		}
		return v0, nil
	}
}

func TestReadInSession(t *testing.T) {
	ctx := context.Background()

	s := &Session{}
	s.Observe(v1) // acknowledged write
	var calls []Level
	cell, level, _ := ReadInSession(ctx, s, reader(map[Level]Cell{One: v0, Quorum: v1}, &calls))
	if cell != v1 || level != Quorum || !reflect.DeepEqual(calls, []Level{One, Quorum}) {
		t.Fatalf("read your writes: %+v %s %v", cell, level, calls)
	}

	s = &Session{}
	calls = nil
	_, _, _ = ReadInSession(ctx, s, reader(map[Level]Cell{One: v2}, &calls))
	cell, _, _ = ReadInSession(ctx, s, reader(map[Level]Cell{One: v1, Quorum: v2}, &calls))
	if cell != v2 || s.Accepts(v1) {
		t.Fatalf("monotonic reads: %+v", cell)
	}

	s = &Session{}
	s.Observe(v1)
	calls = nil
	cell, level, _ = ReadInSession(ctx, s, reader(map[Level]Cell{One: v1}, &calls))
	if cell != v1 || level != One || len(calls) != 1 {
		t.Fatalf("fast path: %+v %s %v", cell, level, calls)
	}
}
