package configpush

import (
	"context"
	"errors"
	"slices"
	"sync"
	"testing"
	"time"
)

type config struct {
	Features  []string
	TimeoutMs int
}

func validate(c config) error {
	if c.TimeoutMs < 1 {
		return errors.New("TimeoutMs must be positive")
	}
	return nil
}

func TestHolderKeepsLastKnownGood(t *testing.T) {
	good := config{Features: []string{"a"}, TimeoutMs: 500}
	h := NewHolder(good, validate)
	if _, err := h.Apply(config{TimeoutMs: 0}); err == nil {
		t.Fatal("invalid config applied")
	}
	if current, version := h.Current(); version != 1 || current.TimeoutMs != 500 {
		t.Fatalf("got %+v v%d, want the initial config", current, version)
	}
	if version, err := h.Apply(config{TimeoutMs: 300}); err != nil || version != 2 {
		t.Fatalf("valid config: version %d, err %v", version, err)
	}
}

// fakeFleet turns a server unhealthy once it gets the config, unless the config is good.
type fakeFleet struct {
	mu         sync.Mutex
	bad        map[int]bool
	goodConfig bool
	rejects    bool
	rolledBack []int
}

func (f *fakeFleet) Push(_ context.Context, target int) error {
	if f.rejects {
		return errors.New("rejected")
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.bad[target] = !f.goodConfig
	return nil
}

func (f *fakeFleet) Healthy(_ context.Context, target int) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	return !f.bad[target]
}

func (f *fakeFleet) Rollback(_ context.Context, target int) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.bad[target] = false
	f.rolledBack = append(f.rolledBack, target)
	return nil
}

var waves = [][]int{{0}, {1, 2, 3}, {4, 5, 6, 7, 8, 9, 10, 11}}

func TestRolloutStopsAfterTheFirstWave(t *testing.T) {
	fleet := &fakeFleet{bad: map[int]bool{}}
	reached, halt, err := Rollout(context.Background(), fleet, waves, 50*time.Millisecond, time.Millisecond)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(reached, []int{0}) || halt == nil || halt.Reason != "unhealthy" {
		t.Fatalf("reached %v, halt %+v", reached, halt)
	}
	if !slices.Equal(fleet.rolledBack, []int{0}) || fleet.bad[0] {
		t.Fatalf("rolled back %v, server 0 bad %v", fleet.rolledBack, fleet.bad[0])
	}
}

func TestRolloutStopsOnRejection(t *testing.T) {
	fleet := &fakeFleet{bad: map[int]bool{}, rejects: true}
	_, halt, err := Rollout(context.Background(), fleet, waves, 50*time.Millisecond, time.Millisecond)
	if err != nil || halt == nil || halt.Reason != "rejected" {
		t.Fatalf("halt %+v, err %v", halt, err)
	}
}

func TestRolloutReachesEveryServerWhenHealthy(t *testing.T) {
	fleet := &fakeFleet{bad: map[int]bool{}, goodConfig: true}
	reached, halt, err := Rollout(context.Background(), fleet, waves, 5*time.Millisecond, time.Millisecond)
	if err != nil || halt != nil || len(reached) != 12 {
		t.Fatalf("reached %d, halt %+v, err %v", len(reached), halt, err)
	}
}
