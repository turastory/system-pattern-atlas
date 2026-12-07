package mttr

import (
	"math"
	"testing"
	"time"
)

var t0 = time.Date(2025, 7, 1, 9, 0, 0, 0, time.UTC)

// incident builds one incident from minutes after t0.
func incident(cause string, det, ack, mit, rec, res float64) Incident {
	at := func(m float64) time.Time { return t0.Add(time.Duration(m * float64(time.Minute))) }
	return Incident{Cause: cause, Start: t0, Detected: at(det), Acknowledged: at(ack),
		Mitigated: at(mit), Recovered: at(rec), Resolved: at(res)}
}

func TestDefinitionsSpanDifferentTimestamps(t *testing.T) {
	log := []Incident{incident("deploy", 5, 8, 40, 60, 3000)}
	want := map[string]float64{"ttd": 5, "tta": 3, "ttm": 40, "recovery": 60, "repair": 52, "respond": 55, "resolve": 3000}
	for _, d := range []Definition{TimeToDetect, TimeToAcknowledge, TimeToMitigate, TimeToRecovery,
		TimeToRepair, TimeToRespond, TimeToResolve} {
		if got := Minutes(log, d, "")[0]; got != want[d.Name] {
			t.Errorf("%s = %v, want %v", d.Name, got, want[d.Name])
		}
	}
}

func TestOneLongIncidentMovesTheMeanNotTheMedian(t *testing.T) {
	var log []Incident
	for _, rec := range []float64{20, 30, 40, 50, 60} {
		log = append(log, incident("other", 1, 2, rec, rec, rec+100))
	}
	before := Summarize(Minutes(log, TimeToRecovery, ""))
	log = append(log, incident("other", 1, 2, 3600, 3600, 3700))
	after := Summarize(Minutes(log, TimeToRecovery, ""))
	if before.Mean != 40 || before.Median != 40 {
		t.Fatalf("before: %+v", before)
	}
	if after.Mean != 633.3333333333334 || after.Median != 45 {
		t.Fatalf("after: %+v", after)
	}
}

func TestPercentileMatchesPercentileCont(t *testing.T) {
	// SELECT percentile_cont(0.9) WITHIN GROUP (ORDER BY v) FROM unnest(ARRAY[1,2,3,4,10]) v; -> 7.6
	if got := Percentile([]float64{10, 1, 3, 2, 4}, 0.9); math.Abs(got-7.6) > 1e-9 {
		t.Fatalf("p90 = %v, want 7.6", got)
	}
	if !math.IsNaN(Percentile(nil, 0.5)) {
		t.Fatal("empty input should give NaN")
	}
}

func TestFailedDeploymentRecoveryCountsOnlyDeploys(t *testing.T) {
	log := []Incident{incident("deploy", 1, 2, 10, 10, 50), incident("other", 1, 2, 90, 90, 200)}
	if got := Minutes(log, TimeToRecovery, "deploy"); len(got) != 1 || got[0] != 10 {
		t.Fatalf("got %v", got)
	}
}
