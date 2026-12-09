package leaky

import (
	"fmt"
	"testing"
)

func TestBothOrdersGiveTheSameSum(t *testing.T) {
	for _, n := range []int{1, 2, 7, 64, 300} {
		m := NewMatrix(n)
		cells := int64(n * n)
		want := cells * (cells - 1) / 2
		if got := SumRows(m); got != want {
			t.Fatalf("n=%d rows: %d, want %d", n, got, want)
		}
		if got := SumColumns(m); got != want {
			t.Fatalf("n=%d columns: %d, want %d", n, got, want)
		}
	}
}

var sink int64

// go test -bench . compares the two orders; the results depend on the machine's caches.
func BenchmarkSum(b *testing.B) {
	for _, n := range []int{256, 1024, 4096} {
		m := NewMatrix(n)
		b.Run(fmt.Sprintf("rows/n=%d", n), func(b *testing.B) {
			for i := 0; i < b.N; i++ {
				sink = SumRows(m)
			}
		})
		b.Run(fmt.Sprintf("columns/n=%d", n), func(b *testing.B) {
			for i := 0; i < b.N; i++ {
				sink = SumColumns(m)
			}
		})
	}
}
