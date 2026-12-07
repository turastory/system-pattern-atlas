package gameday

import (
	"context"
	"fmt"
	"testing"
)

type scripted struct {
	now        int
	errorAt    func(s int) float64
	firingFrom int // -1: never
	calls      []string
}

func (p *scripted) Inject(context.Context) error { p.calls = append(p.calls, "inject"); return nil }
func (p *scripted) Revert(context.Context) error { p.calls = append(p.calls, "revert"); return nil }
func (p *scripted) Runbook(context.Context) error {
	p.calls = append(p.calls, fmt.Sprintf("runbook@%d", p.now))
	return nil
}
func (p *scripted) Tick(context.Context) error { p.now++; return nil }
func (p *scripted) Observe(context.Context, string) (Observation, error) {
	return Observation{ErrorShare: p.errorAt(p.now), Firing: p.firingFrom >= 0 && p.now >= p.firingFrom}, nil
}

var base = Experiment{
	Name: "kill one instance", Hypothesis: "InstanceDown within 60 s, 99% success",
	Alert: "InstanceDown", DetectWithinS: 60, MinSuccess: 0.99,
	MaxErrorShare: 0.05, AbortChecks: 3, MaxDurationS: 90, RunbookAfterS: 10,
}

func TestPassRunsRunbookAfterAlert(t *testing.T) {
	p := &scripted{errorAt: func(int) float64 { return 0 }, firingFrom: 31}
	out, err := Run(context.Background(), base, p)
	if err != nil || out.Verdict != Pass || out.DetectS != 31 || out.RunbookAtS != 41 {
		t.Fatalf("got %+v, %v", out, err)
	}
	if fmt.Sprint(p.calls) != "[inject runbook@41 revert]" {
		t.Fatalf("calls %v", p.calls)
	}
}

func TestGapWhenAlertNeverFires(t *testing.T) {
	e := base
	e.Alert, e.MinSuccess, e.MaxErrorShare, e.AbortChecks = "ErrorRatioHigh", 0, 0.8, 5
	p := &scripted{errorAt: func(s int) float64 {
		if s <= 60 {
			return 0.5
		}
		return 0
	}, firingFrom: -1}
	out, err := Run(context.Background(), e, p)
	if err != nil || out.Verdict != Gap || out.DetectS != -1 || out.AbortedAtS != -1 {
		t.Fatalf("got %+v, %v", out, err)
	}
}

func TestAbortRevertsTheFault(t *testing.T) {
	p := &scripted{errorAt: func(s int) float64 {
		if s >= 4 {
			return 0.17
		}
		return 0
	}, firingFrom: -1}
	out, err := Run(context.Background(), base, p)
	if err != nil || out.Verdict != Aborted || out.AbortedAtS != 6 {
		t.Fatalf("got %+v, %v", out, err)
	}
	if p.calls[len(p.calls)-1] != "revert" {
		t.Fatalf("calls %v", p.calls)
	}
}

func TestJudge(t *testing.T) {
	cases := []struct {
		detect  int
		success float64
		want    Verdict
	}{{75, 1, Gap}, {31, 0.98, Gap}, {31, 0.995, Pass}, {-1, 1, Gap}}
	for _, c := range cases {
		if got := Judge(base, c.detect, c.success, false); got != c.want {
			t.Errorf("Judge(%d, %v) = %s, want %s", c.detect, c.success, got, c.want)
		}
	}
}
