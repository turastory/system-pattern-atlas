package crdt

import (
	"reflect"
	"testing"
)

func TestGCounterConvergesInAnyOrder(t *testing.T) {
	alice := GCounter{}
	alice.Increment("r1", 1)
	aliceFirst := GCounter{"r1": 1}
	alice.Increment("r1", 1)
	bob := GCounter{}
	bob.Increment("r2", 3)

	// r3 receives Alice's newer state, Bob's, Alice's older one late, then Bob's again.
	r3 := GCounter{}
	for _, state := range []GCounter{alice, bob, aliceFirst, bob} {
		r3.Merge(state)
	}
	r1 := GCounter{}
	for _, state := range []GCounter{bob, alice} {
		r1.Merge(state)
	}
	if r3.Value() != 5 || !reflect.DeepEqual(r1, r3) {
		t.Fatalf("r1=%v r3=%v, want both {r1:2 r2:3}", r1, r3)
	}
}

func TestORSetRemoveAndConcurrentAdd(t *testing.T) {
	start := NewORSet()
	start.Add("milk", "a0")

	alice := start.Clone()
	alice.Remove("milk")
	bob := start.Clone()
	bob.Add("eggs", "b1")

	ab := alice.Clone()
	ab.Merge(bob)
	ba := bob.Clone()
	ba.Merge(alice)
	if !reflect.DeepEqual(ab.Elements(), []string{"eggs"}) || !reflect.DeepEqual(ab, ba) {
		t.Fatalf("ab=%v ba=%v, want both [eggs]", ab.Elements(), ba.Elements())
	}
	if ab.Tombstones() != 1 {
		t.Fatalf("tombstones=%d, want 1", ab.Tombstones())
	}
}

func TestORSetAddWins(t *testing.T) {
	start := NewORSet()
	start.Add("milk", "a0")
	alice := start.Clone()
	alice.Remove("milk")
	bob := start.Clone()
	bob.Add("milk", "b1")

	alice.Merge(bob)
	if got := alice.Elements(); !reflect.DeepEqual(got, []string{"milk"}) {
		t.Fatalf("got %v, want [milk]", got)
	}
}

func TestGCounterRefusesToShrink(t *testing.T) {
	defer func() {
		if recover() == nil {
			t.Fatal("want a panic")
		}
	}()
	GCounter{}.Increment("r1", -1)
}
