package activepassive

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"
)

func TestDetectorFailsAfterThresholdMissesInARow(t *testing.T) {
	d := &Detector{Threshold: 3}
	steps := []struct {
		ok   bool
		want Health
	}{
		{false, Suspect}, {false, Suspect}, {true, Healthy},
		{false, Suspect}, {false, Suspect}, {false, Failed}, {true, Failed},
	}
	for i, step := range steps {
		if got := d.Record(step.ok); got != step.want {
			t.Fatalf("step %d: got %v, want %v", i, got, step.want)
		}
	}
}

func TestMonitorPromotesOnceAfterTheThreshold(t *testing.T) {
	var probes, promotions atomic.Int32
	m := &Monitor{
		Interval:         time.Millisecond,
		FailureThreshold: 3,
		Probe: func(context.Context) error {
			if probes.Add(1) <= 2 {
				return nil
			}
			return errors.New("no answer")
		},
		Promote: func(context.Context) error {
			promotions.Add(1)
			return nil
		},
	}
	if err := m.Run(context.Background()); err != nil {
		t.Fatal(err)
	}
	if probes.Load() != 5 || promotions.Load() != 1 {
		t.Fatalf("probes %d, promotions %d", probes.Load(), promotions.Load())
	}
}

func TestMonitorRejectsAZeroThreshold(t *testing.T) {
	m := &Monitor{Interval: time.Millisecond}
	if err := m.Run(context.Background()); !errors.Is(err, ErrBadThreshold) {
		t.Fatalf("got %v", err)
	}
}
