package readreplica

import (
	"database/sql"
	"reflect"
	"testing"
	"time"
)

func router(maxLag time.Duration, lags map[string]time.Duration) *Router {
	r := &Router{Replicas: []Replica{{Name: "r1"}, {Name: "r2"}}, MaxLag: maxLag}
	r.SetLags(lags)
	return r
}

func reads(r *Router, n int) []string {
	var names []string
	for i := 0; i < n; i++ {
		_, name := r.ForRead()
		names = append(names, name)
	}
	return names
}

func TestAlternatesReplicasWithinTheLimit(t *testing.T) {
	r := router(5*time.Second, map[string]time.Duration{"r1": 0, "r2": 1940 * time.Millisecond})
	if got := reads(r, 4); !reflect.DeepEqual(got, []string{"r1", "r2", "r1", "r2"}) {
		t.Fatalf("got %v", got)
	}
}

func TestSkipsAReplicaOverTheLimit(t *testing.T) {
	r := router(time.Second, map[string]time.Duration{"r1": 0, "r2": 1940 * time.Millisecond})
	if got := reads(r, 3); !reflect.DeepEqual(got, []string{"r1", "r1", "r1"}) {
		t.Fatalf("got %v", got)
	}
}

func TestFallsBackToThePrimary(t *testing.T) {
	r := router(time.Second, map[string]time.Duration{"r2": 2 * time.Second})
	if got := reads(r, 2); !reflect.DeepEqual(got, []string{"primary", "primary"}) {
		t.Fatalf("got %v", got)
	}
}

func TestCountsACaughtUpStandbyAsNotBehind(t *testing.T) {
	none := sql.NullFloat64{}
	behind := sql.NullFloat64{Float64: 4096, Valid: true}
	if got := lagOf(none, sql.NullFloat64{Float64: 0, Valid: true}); got != 0 {
		t.Fatalf("got %v", got)
	}
	if got := lagOf(none, behind); got <= time.Hour {
		t.Fatalf("unknown lag %v should count as too far behind", got)
	}
	if got := lagOf(sql.NullFloat64{Float64: 1500, Valid: true}, behind); got != 1500*time.Millisecond {
		t.Fatalf("got %v", got)
	}
}
