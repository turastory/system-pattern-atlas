package mitigatefirst

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"
)

func TestKillSwitch(t *testing.T) {
	var k KillSwitch
	if k.On() {
		t.Fatal("zero value should be off")
	}
	k.Set(true)
	if !k.On() {
		t.Fatal("Set(true) should turn it on")
	}
	k.Set(false)
	if k.On() {
		t.Fatal("Set(false) should turn it off")
	}
}

func TestAdmissionShedsWhenQueueIsFull(t *testing.T) {
	a := NewAdmission(1, 1)
	release := make(chan struct{})
	started := make(chan struct{})
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		_ = a.Do(context.Background(), func() { close(started); <-release })
	}()
	<-started
	go func() {
		defer wg.Done()
		_ = a.Do(context.Background(), func() {})
	}()
	// One running and one waiting: the third is refused at once.
	deadline := time.Now().Add(time.Second)
	for len(a.tickets) < 2 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if err := a.Do(context.Background(), func() {}); !errors.Is(err, ErrShed) {
		t.Fatalf("got %v, want ErrShed", err)
	}
	close(release)
	wg.Wait()
	if err := a.Do(context.Background(), func() {}); err != nil {
		t.Fatalf("after the queue drained: %v", err)
	}
}

func TestAdmissionGivesUpWithTheCaller(t *testing.T) {
	a := NewAdmission(1, 4)
	release := make(chan struct{})
	started := make(chan struct{})
	go func() { _ = a.Do(context.Background(), func() { close(started); <-release }) }()
	<-started
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Millisecond)
	defer cancel()
	if err := a.Do(ctx, func() {}); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("got %v, want DeadlineExceeded", err)
	}
	close(release)
}

func TestDrainSafeMatchesTheRecordedCases(t *testing.T) {
	cases := []struct {
		name string
		f    Fleet
		safe bool
		add  int
	}{
		// 3 instances of 160 req/s, one bad: 150 req/s fit on two, 380 do not.
		{"light load", Fleet{Instances: 3, Bad: 1, PerInstanceRPS: 160, LoadRPS: 150}, true, 0},
		{"heavy load", Fleet{Instances: 3, Bad: 1, PerInstanceRPS: 160, LoadRPS: 380}, false, 1},
		{"after upsizing", Fleet{Instances: 4, Bad: 1, PerInstanceRPS: 160, LoadRPS: 380}, true, 0},
	}
	for _, c := range cases {
		u, safe, add := DrainSafe(c.f)
		if safe != c.safe || add != c.add {
			t.Errorf("%s: utilization %.2f safe %v add %d, want safe %v add %d", c.name, u, safe, add, c.safe, c.add)
		}
	}
}
