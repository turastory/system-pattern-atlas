// Package universalscalabilitylaw fits Neil Gunther's Universal Scalability Law to measured
// throughput:
//
//	C(N) = N / (1 + alpha (N - 1) + beta N (N - 1))
//
// C(N) is throughput at concurrency N relative to N = 1. Alpha is contention (waiting in line for
// something shared), beta is coherency (the cost of keeping shared data consistent, which grows
// with every pair of workers). Gunther's hardware form names them sigma and kappa. With beta = 0
// the law is Amdahl's law and C(N) levels off below 1 / alpha; with beta > 0 throughput peaks at
// N = sqrt((1 - alpha) / beta) and falls after it.
//
// Fit uses ordinary least squares on the linear form N / C(N) - 1 = alpha (N - 1) + beta N (N - 1),
// with the N = 1 measurement as the baseline. Gunther fits the rational form by nonlinear
// regression (R nls) and also estimates X(1); this linear fit is simpler and weights points
// differently, so compare its error before trusting a peak.
package universalscalabilitylaw

import (
	"errors"
	"math"
)

// Point is one measurement: throughput (operations per second) at concurrency N.
type Point struct {
	N          int
	Throughput float64
}

// Model holds the two USL coefficients.
type Model struct {
	Alpha float64
	Beta  float64
}

// Capacity is C(N), throughput relative to one worker.
func (m Model) Capacity(n float64) float64 {
	return n / (1 + m.Alpha*(n-1) + m.Beta*n*(n-1))
}

// Peak is the concurrency with the highest throughput, or +Inf when beta is 0.
func (m Model) Peak() float64 {
	if m.Beta <= 0 {
		return math.Inf(1)
	}
	return math.Sqrt((1 - m.Alpha) / m.Beta)
}

// ErrNoBaseline means the points have no N = 1 measurement to divide by.
var ErrNoBaseline = errors.New("usl: need a measurement at N = 1")

func baseline(points []Point) (float64, error) {
	for _, p := range points {
		if p.N == 1 && p.Throughput > 0 {
			return p.Throughput, nil
		}
	}
	return 0, ErrNoBaseline
}

// Fit estimates alpha and beta, keeping both at zero or above.
func Fit(points []Point) (Model, error) {
	one, err := baseline(points)
	if err != nil {
		return Model{}, err
	}
	var s11, s12, s22, s1y, s2y float64
	for _, p := range points {
		if p.N <= 1 {
			continue
		}
		n := float64(p.N)
		x1, x2 := n-1, n*(n-1)
		y := n/(p.Throughput/one) - 1
		s11 += x1 * x1
		s12 += x1 * x2
		s22 += x2 * x2
		s1y += x1 * y
		s2y += x2 * y
	}
	if s11 == 0 {
		return Model{}, nil
	}
	det := s11*s22 - s12*s12
	alpha, beta := 0.0, 0.0
	if det != 0 {
		alpha = (s1y*s22 - s2y*s12) / det
		beta = (s2y*s11 - s1y*s12) / det
	}
	switch {
	case det == 0 || beta < 0:
		// No coherency term: fit contention alone.
		return Model{Alpha: math.Max(0, s1y/s11)}, nil
	case alpha < 0:
		return Model{Beta: math.Max(0, s2y/s22)}, nil
	}
	return Model{Alpha: alpha, Beta: beta}, nil
}

// FitAmdahl fits contention alone (beta = 0), which is Amdahl's law.
func FitAmdahl(points []Point) (Model, error) {
	one, err := baseline(points)
	if err != nil {
		return Model{}, err
	}
	var s11, s1y float64
	for _, p := range points {
		if p.N <= 1 {
			continue
		}
		n := float64(p.N)
		s11 += (n - 1) * (n - 1)
		s1y += (n - 1) * (n/(p.Throughput/one) - 1)
	}
	if s11 == 0 {
		return Model{}, nil
	}
	return Model{Alpha: math.Max(0, s1y/s11)}, nil
}

// MeanAbsPercentError is the mean of |model - measured| / measured over the points, in percent,
// with the model scaled by the N = 1 throughput.
func MeanAbsPercentError(m Model, points []Point) (float64, error) {
	one, err := baseline(points)
	if err != nil {
		return 0, err
	}
	var sum float64
	for _, p := range points {
		predicted := one * m.Capacity(float64(p.N))
		sum += math.Abs(predicted-p.Throughput) / p.Throughput
	}
	return 100 * sum / float64(len(points)), nil
}
