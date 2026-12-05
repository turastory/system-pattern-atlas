package dnsfailover

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestTargetChangesAfterThresholdInARow(t *testing.T) {
	target := &Target{Threshold: 3}
	got := []bool{}
	for _, passed := range []bool{false, false, true, false, false, false} {
		got = append(got, target.Record(passed))
	}
	want := []bool{true, true, true, true, true, false}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("step %d: got %v want %v", i, got, want)
		}
	}
}

func TestChooseFollowsRoute53FailoverRules(t *testing.T) {
	up := func() *Target { return &Target{Threshold: 1} }
	down := func() *Target { tg := &Target{Threshold: 1}; tg.Record(false); return tg }
	if p := up(); Choose(p, down()) != p {
		t.Fatal("healthy primary must answer")
	}
	if s := up(); Choose(down(), s) != s {
		t.Fatal("unhealthy primary with healthy secondary must answer with the secondary")
	}
	if p := down(); Choose(p, down()) != p {
		t.Fatal("both unhealthy must answer with the primary")
	}
}

func TestRunPublishesTheSecondaryWhenThePrimaryDies(t *testing.T) {
	var alive atomic.Bool
	alive.Store(true)
	primarySrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if !alive.Load() {
			w.WriteHeader(http.StatusServiceUnavailable)
		}
	}))
	defer primarySrv.Close()
	secondarySrv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	defer secondarySrv.Close()

	primary := &Target{Name: "a", URL: primarySrv.URL, Threshold: 3}
	secondary := &Target{Name: "b", URL: secondarySrv.URL, Threshold: 3}
	published := make(chan string, 4)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	go Run(ctx, primary, secondary, 20*time.Millisecond, func(t *Target) { published <- t.Name })

	if got := <-published; got != "a" {
		t.Fatalf("first answer %q", got)
	}
	alive.Store(false)
	select {
	case got := <-published:
		if got != "b" {
			t.Fatalf("after failure %q", got)
		}
	case <-ctx.Done():
		t.Fatal("never switched to the secondary")
	}
}
