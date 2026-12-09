package universalscalabilitylaw

import (
	"errors"
	"math"
	"testing"
)

// memcached 1.2.8 in Gunther, Subramanyam and Parvu (arXiv:1105.4301, Table 27.2):
// alpha 0.0255, beta 0.0210, peak 6.8121 threads.
var memcached = Model{Alpha: 0.0255, Beta: 0.0210}

func pointsFrom(m Model, one float64, ns ...int) []Point {
	points := make([]Point, 0, len(ns))
	for _, n := range ns {
		points = append(points, Point{N: n, Throughput: one * m.Capacity(float64(n))})
	}
	return points
}

func near(t *testing.T, name string, got, want, tolerance float64) {
	t.Helper()
	if math.Abs(got-want) > tolerance {
		t.Errorf("%s = %.6f, want %.6f", name, got, want)
	}
}

func TestPeakMatchesThePublishedValue(t *testing.T) {
	near(t, "peak", memcached.Peak(), 6.8121, 0.0001)
	if !math.IsInf(Model{Alpha: 0.1}.Peak(), 1) {
		t.Error("Amdahl (beta 0) has no peak")
	}
}

func TestFitRecoversTheCoefficients(t *testing.T) {
	points := pointsFrom(memcached, 50_000, 1, 2, 4, 6, 8, 10, 12)
	m, err := Fit(points)
	if err != nil {
		t.Fatal(err)
	}
	near(t, "alpha", m.Alpha, memcached.Alpha, 1e-9)
	near(t, "beta", m.Beta, memcached.Beta, 1e-9)
	mape, _ := MeanAbsPercentError(m, points)
	near(t, "error", mape, 0, 1e-9)
}

func TestAmdahlMissesTheRetrogradeTail(t *testing.T) {
	points := pointsFrom(memcached, 50_000, 1, 2, 4, 6, 8, 10, 12)
	amdahl, _ := FitAmdahl(points)
	if amdahl.Beta != 0 || amdahl.Alpha <= 0 {
		t.Fatalf("Amdahl fit = %+v", amdahl)
	}
	// Amdahl only levels off, so it overshoots where the measurements fall.
	at12 := amdahl.Capacity(12) * 50_000
	if at12 <= points[len(points)-1].Throughput {
		t.Errorf("Amdahl at 12 = %.0f, measured %.0f", at12, points[len(points)-1].Throughput)
	}
	mape, _ := MeanAbsPercentError(amdahl, points)
	if mape < 5 {
		t.Errorf("Amdahl error %.2f%% is too small for a retrograde series", mape)
	}
}

func TestFitKeepsCoefficientsNonNegative(t *testing.T) {
	// Perfectly linear scaling: nothing to explain.
	m, err := Fit([]Point{{1, 100}, {2, 200}, {4, 400}})
	if err != nil {
		t.Fatal(err)
	}
	if m.Alpha != 0 || m.Beta != 0 {
		t.Errorf("linear fit = %+v", m)
	}
	// Flat after 2 with no fall: contention only.
	m, _ = Fit([]Point{{1, 100}, {2, 150}, {4, 160}, {8, 165}})
	if m.Alpha < 0 || m.Beta < 0 {
		t.Errorf("fit = %+v", m)
	}
}

func TestFitNeedsABaseline(t *testing.T) {
	if _, err := Fit([]Point{{2, 100}, {4, 150}}); !errors.Is(err, ErrNoBaseline) {
		t.Errorf("err = %v", err)
	}
}
