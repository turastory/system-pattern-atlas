package gustafsonslaw

import (
	"math"
	"testing"
	"time"
)

func near(t *testing.T, name string, got, want, tolerance float64) {
	t.Helper()
	if math.Abs(got-want) > tolerance {
		t.Errorf("%s = %.4f, want %.4f", name, got, want)
	}
}

// Figure 1 of Gustafson, "Reevaluating Amdahl's Law" (CACM 31(5), 1988): Amdahl speedup on
// 1024 processors at the 0, 1, 2 and 4 percent ticks, rounded as the figure labels them.
func TestAmdahlMatchesGustafsonsFigure1(t *testing.T) {
	for _, c := range []struct {
		serial float64
		want   float64
	}{{0, 1024}, {0.01, 91}, {0.02, 48}, {0.04, 24}} {
		near(t, "speedup", math.Round(AmdahlSpeedup(c.serial, 1024)), c.want, 0)
	}
}

func TestScaledSpeedupIsALine(t *testing.T) {
	// s' between 0.4 and 0.8 percent at N = 1024, the range of the paper's three applications.
	near(t, "s'=0.004", ScaledSpeedup(0.004, 1024), 1019.908, 0.001)
	near(t, "s'=0.008", ScaledSpeedup(0.008, 1024), 1015.816, 0.001)
	near(t, "N=1", ScaledSpeedup(0.3, 1), 1, 1e-12)
}

func TestTheTwoLawsAgreeOnTheSameJob(t *testing.T) {
	for _, n := range []int{2, 8, 64, 1024} {
		for _, sPrime := range []float64{0.001, 0.1, 0.5} {
			s := FixedSizeFraction(sPrime, n)
			near(t, "amdahl(s) = gustafson(s')", AmdahlSpeedup(s, n), ScaledSpeedup(sPrime, n), 1e-9)
		}
	}
}

func TestSerialFractionAndSpeedupFromRuns(t *testing.T) {
	one := Run{Workers: 1, Wall: 10 * time.Millisecond, Serial: time.Millisecond}
	eight := Run{Workers: 8, Wall: 2125 * time.Microsecond, Serial: time.Millisecond}
	near(t, "s", one.SerialFraction(), 0.1, 1e-12)
	near(t, "speedup", Speedup(one, eight), AmdahlSpeedup(0.1, 8), 1e-9)
}
