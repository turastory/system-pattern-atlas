// Package mttr computes incident time metrics from an incident log, the same way as
// incidentMetrics.ts: every definition names the two timestamps it spans, and a summary reports
// the median and the 90th percentile beside the mean, because one long incident moves the mean
// far more than the median.
package mttr

import (
	"math"
	"slices"
	"time"
)

type Incident struct {
	ID string
	// Cause is "deploy" or "other"; DORA's failed deployment recovery time counts only "deploy".
	Cause                                                         string
	Start, Detected, Acknowledged, Mitigated, Recovered, Resolved time.Time
}

// Definition picks the two timestamps of one interval.
type Definition struct {
	Name     string
	From, To func(Incident) time.Time
}

var (
	start     = func(i Incident) time.Time { return i.Start }
	detected  = func(i Incident) time.Time { return i.Detected }
	acked     = func(i Incident) time.Time { return i.Acknowledged }
	mitigated = func(i Incident) time.Time { return i.Mitigated }
	recovered = func(i Incident) time.Time { return i.Recovered }
	resolved  = func(i Incident) time.Time { return i.Resolved }
)

var (
	TimeToDetect      = Definition{"ttd", start, detected}
	TimeToAcknowledge = Definition{"tta", detected, acked}
	TimeToMitigate    = Definition{"ttm", start, mitigated}
	TimeToRecovery    = Definition{"recovery", start, recovered}
	TimeToRepair      = Definition{"repair", acked, recovered}
	TimeToRespond     = Definition{"respond", detected, recovered}
	TimeToResolve     = Definition{"resolve", start, resolved}
)

// Minutes returns each incident's minutes in d. A non-empty cause keeps only those incidents.
func Minutes(incidents []Incident, d Definition, cause string) []float64 {
	out := make([]float64, 0, len(incidents))
	for _, i := range incidents {
		if cause != "" && i.Cause != cause {
			continue
		}
		out = append(out, d.To(i).Sub(d.From(i)).Minutes())
	}
	return out
}

// Percentile interpolates linearly between the closest ranks, like PostgreSQL percentile_cont.
func Percentile(values []float64, p float64) float64 {
	if len(values) == 0 {
		return math.NaN()
	}
	sorted := slices.Clone(values)
	slices.Sort(sorted)
	rank := p * float64(len(sorted)-1)
	low, high := int(math.Floor(rank)), int(math.Ceil(rank))
	return sorted[low] + (sorted[high]-sorted[low])*(rank-float64(low))
}

type Summary struct {
	N                      int
	Mean, Median, P90, Max float64
}

func Summarize(values []float64) Summary {
	if len(values) == 0 {
		return Summary{Mean: math.NaN(), Median: math.NaN(), P90: math.NaN(), Max: math.NaN()}
	}
	sum := 0.0
	for _, v := range values {
		sum += v
	}
	return Summary{
		N:      len(values),
		Mean:   sum / float64(len(values)),
		Median: Percentile(values, 0.5),
		P90:    Percentile(values, 0.9),
		Max:    slices.Max(values),
	}
}
