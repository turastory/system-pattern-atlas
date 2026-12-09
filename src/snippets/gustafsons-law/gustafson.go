// Package gustafsonslaw compares fixed-size and scaled-size speedup.
//
// Amdahl's law fixes the problem: s is the serial share of the time on one processor, and N
// processors give 1 / (s + (1 - s) / N). Gustafson's scaled speedup grows the problem with the
// processors: s' is the serial share of the time measured on the N-processor run, and one processor
// would need s' + (1 - s') N times as long, so the scaled speedup is N + (1 - N) s'.
//
// The two do not contradict each other. They measure the serial share on different runs, and
// FixedSizeFraction converts one into the other.
package gustafsonslaw

import "time"

// AmdahlSpeedup is the fixed-size speedup on n processors for serial share s measured on one.
func AmdahlSpeedup(s float64, n int) float64 {
	return 1 / (s + (1-s)/float64(n))
}

// ScaledSpeedup is Gustafson's scaled speedup on n processors for serial share sPrime measured on
// the n-processor run.
func ScaledSpeedup(sPrime float64, n int) float64 {
	return float64(n) + (1-float64(n))*sPrime
}

// FixedSizeFraction is the serial share the same scaled job has when it runs on one processor:
// s' / (s' + (1 - s') n). Amdahl's law with this share gives the scaled speedup back.
func FixedSizeFraction(sPrime float64, n int) float64 {
	return sPrime / (sPrime + (1-sPrime)*float64(n))
}

// Run is one measured run of a fork-join job.
type Run struct {
	Workers int
	// Wall is the whole run; Serial is the part only one worker can do.
	Wall, Serial time.Duration
}

// SerialFraction is the serial share of this run's wall time.
func (r Run) SerialFraction() float64 {
	return float64(r.Serial) / float64(r.Wall)
}

// Speedup is how many times faster run is than base.
func Speedup(base, run Run) float64 {
	return float64(base.Wall) / float64(run.Wall)
}
