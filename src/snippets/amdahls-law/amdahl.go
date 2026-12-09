// Package amdahlslaw predicts the speedup of a fixed amount of work on n processors and fits the
// serial fraction from measured speedups, the way amdahl.ts does:
//   - Speedup(s, n) = 1 / (s + (1 - s) / n), where s is the share of the one-processor run time
//     that cannot run in parallel; it never passes 1 / s however large n gets;
//   - FitSerial estimates s from measured (n, speedup) pairs by least squares on 1/speedup,
//     which is linear in s;
//   - Job is a CPU-bound job with a tunable serial part, run on GOMAXPROCS goroutines, for
//     measuring real speedups with go test -bench -cpu 1,2,4,8.
package amdahlslaw

import (
	"runtime"
	"sync"
)

// Speedup is Amdahl's predicted speedup on n processors for serial fraction s.
func Speedup(s float64, n int) float64 {
	return 1 / (s + (1-s)/float64(n))
}

// Limit is the speedup no number of processors can pass: 1 / s.
func Limit(s float64) float64 {
	return 1 / s
}

// Point is one measurement: speedup T(1) / T(N) on N processors.
type Point struct {
	N       int
	Speedup float64
}

// FitSerial returns the s that best fits the points. With y = 1/speedup - 1/n and
// x = 1 - 1/n, Amdahl's law says y = s x, so the least-squares s is Σxy / Σx². Points with N = 1
// carry no information about s and drop out.
func FitSerial(points []Point) float64 {
	var sxy, sxx float64
	for _, p := range points {
		n := float64(p.N)
		x := 1 - 1/n
		y := 1/p.Speedup - 1/n
		sxy += x * y
		sxx += x * x
	}
	if sxx == 0 {
		return 0
	}
	return sxy / sxx
}

// mix is SplitMix64's finalizer: a few multiplies and shifts per call, no memory traffic.
func mix(x uint64) uint64 {
	x += 0x9e3779b97f4a7c15
	x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9
	x = (x ^ (x >> 27)) * 0x94d049bb133111eb
	return x ^ (x >> 31)
}

// Job does items units of work. The first serial share is a chain where each step needs the
// previous result, so it runs on one goroutine; the rest is a sum of independent terms split
// evenly over GOMAXPROCS goroutines. The result does not depend on how many goroutines ran.
func Job(items int, serial float64) uint64 {
	chain := int(float64(items) * serial)
	var x uint64
	for i := range chain {
		x = mix(x ^ uint64(i))
	}
	rest := items - chain
	workers := runtime.GOMAXPROCS(0)
	sums := make([]uint64, workers)
	var wg sync.WaitGroup
	for w := range workers {
		lo, hi := chain+rest*w/workers, chain+rest*(w+1)/workers
		wg.Add(1)
		go func() {
			defer wg.Done()
			var sum uint64
			for i := lo; i < hi; i++ {
				sum += mix(uint64(i))
			}
			sums[w] = sum
		}()
	}
	wg.Wait()
	for _, s := range sums {
		x += s
	}
	return x
}
