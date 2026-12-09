package amdahlslaw

import (
	"math"
	"runtime"
	"testing"
)

func near(t *testing.T, name string, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 1e-9 {
		t.Errorf("%s = %v, want %v", name, got, want)
	}
}

func TestSpeedup(t *testing.T) {
	near(t, "no serial part", Speedup(0, 8), 8)
	near(t, "5% serial on 8", Speedup(0.05, 8), 1/(0.05+0.95/8))
	near(t, "everything serial", Speedup(1, 64), 1)
	near(t, "one processor", Speedup(0.3, 1), 1)
	near(t, "limit at 5%", Limit(0.05), 20)
	// Gustafson's Figure 1: s = 1% on 1024 processors is about 91x.
	if got := Speedup(0.01, 1024); math.Round(got) != 91 {
		t.Errorf("Speedup(0.01, 1024) = %v", got)
	}
}

func TestSpeedupNeverPassesTheLimit(t *testing.T) {
	for _, s := range []float64{0.01, 0.05, 0.2, 0.5} {
		prev := 0.0
		for n := 1; n <= 1<<16; n *= 2 {
			got := Speedup(s, n)
			if got <= prev || got >= Limit(s) {
				t.Fatalf("s=%v n=%d: %v after %v, limit %v", s, n, got, prev, Limit(s))
			}
			prev = got
		}
	}
}

func TestFitSerialRecoversSFromExactSpeedups(t *testing.T) {
	for _, s := range []float64{0, 0.05, 0.2, 0.5} {
		var points []Point
		for _, n := range []int{1, 2, 4, 8} {
			points = append(points, Point{n, Speedup(s, n)})
		}
		near(t, "fit", FitSerial(points), s)
	}
	near(t, "only n=1", FitSerial([]Point{{1, 1}}), 0)
}

func TestJobResultDoesNotDependOnGoroutines(t *testing.T) {
	defer runtime.GOMAXPROCS(runtime.GOMAXPROCS(0))
	for _, serial := range []float64{0, 0.2, 1} {
		runtime.GOMAXPROCS(1)
		want := Job(10_000, serial)
		for _, n := range []int{2, 3, 4, 7} {
			runtime.GOMAXPROCS(n)
			if got := Job(10_000, serial); got != want {
				t.Fatalf("serial %v on %d: %x, want %x", serial, n, got, want)
			}
		}
	}
}

func BenchmarkJob(b *testing.B) {
	for i := 0; i < b.N; i++ {
		Job(1<<20, 0.05)
	}
}
