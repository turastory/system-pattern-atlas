package vectorclock

import (
	"maps"
	"slices"
	"testing"
)

func TestCompare(t *testing.T) {
	cases := []struct {
		a, b Clock
		want Order
	}{
		{Clock{"r1": 1}, Clock{"r1": 1, "r2": 1}, Before},
		{Clock{"r1": 2, "r2": 1}, Clock{"r1": 1, "r2": 1}, After},
		{Clock{"r1": 1}, Clock{"r1": 1, "r2": 0}, Equal},
		{Clock{"r1": 2}, Clock{"r1": 1, "r2": 1}, Concurrent},
	}
	for _, c := range cases {
		if got := Compare(c.a, c.b); got != c.want {
			t.Errorf("Compare(%v, %v) = %v, want %v", c.a, c.b, got, c.want)
		}
	}
}

func TestConcurrentWritesBecomeSiblings(t *testing.T) {
	var s Store
	s.Write("milk", Clock{}, "r1")
	_, seen := s.Read()
	s.Write("milk,eggs", seen, "r1")
	s.Write("milk,bread", seen, "r2")
	values, context := s.Read()
	if !slices.Equal(values, []string{"milk,eggs", "milk,bread"}) {
		t.Fatalf("values = %v, want both siblings", values)
	}

	merged := s.Write("milk,eggs,bread", context, "r1")
	if want := (Clock{"r1": 3, "r2": 1}); !maps.Equal(merged.Clock, want) {
		t.Fatalf("merged clock = %v, want %v", merged.Clock, want)
	}
	if values, _ := s.Read(); !slices.Equal(values, []string{"milk,eggs,bread"}) {
		t.Fatalf("values after merge = %v", values)
	}
}

func TestStaleVersionIsIgnored(t *testing.T) {
	var s Store
	first := s.Write("milk", Clock{}, "r1")
	_, seen := s.Read()
	s.Write("milk,bread", seen, "r2")
	s.Receive(first)
	if values, _ := s.Read(); !slices.Equal(values, []string{"milk,bread"}) {
		t.Fatalf("values = %v, want only the descendant", values)
	}
}
