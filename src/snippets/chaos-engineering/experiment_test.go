//go:build go1.25

// The module says go 1.22, so the default is asynctimerchan=1, and synctest panics unless it is 0.
//go:debug asynctimerchan=0

package chaosengineering

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"testing/synctest"
	"time"
)

// recommendations answers after 30 ms.
func recommendations(ctx context.Context, user string) ([]string, error) {
	select {
	case <-time.After(30 * time.Millisecond):
		return []string{"for " + user}, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// userIn returns the first user ID that Assign puts in group g.
func userIn(t *testing.T, g Group, percent int) string {
	for i := range 10_000 {
		user := fmt.Sprintf("user-%04d", i)
		if Assign(user, percent) == g {
			return user
		}
	}
	t.Fatalf("no user in group %d", g)
	return ""
}

func TestAssignSplitsUsersIntoGroupsOfTheSameSize(t *testing.T) {
	counts := map[Group]int{}
	for i := range 10_000 {
		counts[Assign(fmt.Sprintf("user-%04d", i), 5)]++
	}
	for _, g := range []Group{Experiment, Control} {
		if counts[g] < 400 || counts[g] > 600 {
			t.Fatalf("group %d has %d of 10000 users, want about 500", g, counts[g])
		}
	}
	for i := range 1000 {
		if Assign(fmt.Sprintf("user-%04d", i), 60) == Control {
			t.Fatal("percent 60 leaves no room for a control group of the same size")
		}
	}
}

func TestLatencyHitsOnlyTheExperimentGroup(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		in := NewInjector(Latency, 2*time.Second, 5)
		in.Start()
		defer in.Stop()
		dep := in.Wrap(recommendations)
		for g, want := range map[Group]time.Duration{
			Control:    30 * time.Millisecond,
			Experiment: 2*time.Second + 30*time.Millisecond,
		} {
			start := time.Now()
			if _, err := dep(context.Background(), userIn(t, g, 5)); err != nil {
				t.Fatal(err)
			}
			if got := time.Since(start); got != want {
				t.Fatalf("group %d took %v, want %v", g, got, want)
			}
		}
		in.Stop()
		start := time.Now()
		if _, err := dep(context.Background(), userIn(t, Experiment, 5)); err != nil ||
			time.Since(start) != 30*time.Millisecond {
			t.Fatalf("after Stop: err=%v, took %v", err, time.Since(start))
		}
	})
}

func TestTimeoutAndFallbackKeepTheExperimentGroupFast(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		in := NewInjector(Latency, 2*time.Second, 5)
		in.Start()
		defer in.Stop()
		start := time.Now()
		got, degraded := CallWithFallback(context.Background(), in.Wrap(recommendations),
			userIn(t, Experiment, 5), 150*time.Millisecond, []string{"bestsellers"})
		if !degraded || got[0] != "bestsellers" || time.Since(start) != 150*time.Millisecond {
			t.Fatalf("got %v degraded=%v after %v", got, degraded, time.Since(start))
		}
	})
}

func TestBlackholeWaitsUntilTheFaultIsReverted(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		in := NewInjector(Blackhole, 0, 5)
		in.Start()
		done := make(chan error, 1)
		go func() {
			_, err := in.Wrap(recommendations)(context.Background(), userIn(t, Experiment, 5))
			done <- err
		}()
		time.Sleep(time.Minute)
		synctest.Wait()
		select {
		case <-done:
			t.Fatal("a blackholed call without a deadline returned on its own")
		default:
		}
		in.Stop()
		if err := <-done; !errors.Is(err, ErrInjected) {
			t.Fatalf("err = %v", err)
		}
	})
}

func stats(ok, failed int, latency time.Duration) Stats {
	var s Stats
	for range ok {
		s.Add(true, latency)
	}
	for range failed {
		s.Add(false, time.Second)
	}
	return s
}

func TestJudgeComparesTheGroups(t *testing.T) {
	steady := SteadyState{MinSuccess: 0.995, MaxP99: 250 * time.Millisecond}
	healthy := stats(300, 0, 57*time.Millisecond)
	// An injected error fails fast: the p99 stays low and only the success rate drops.
	fastErrors := stats(0, 0, 0)
	for range 276 {
		fastErrors.Add(false, 2*time.Millisecond)
	}
	for _, tc := range []struct {
		control, experiment Stats
		want                Verdict
	}{
		{healthy, stats(276, 0, 152*time.Millisecond), Holds},
		{healthy, stats(0, 276, 0), Disproved},
		{healthy, stats(276, 0, time.Second), Disproved},
		{healthy, fastErrors, Disproved},
		{stats(18, 282, 0), stats(0, 276, 0), Inconclusive},
	} {
		if got := Judge(steady, tc.control, tc.experiment); got != tc.want {
			t.Fatalf("got %s, want %s", got, tc.want)
		}
	}
}

func TestMonitorAbortsAfterFailureThresholdBadChecks(t *testing.T) {
	m := &Monitor{MinSuccess: 0.95, FailureThreshold: 3}
	bad := stats(0, 5, 0)
	checks := []Stats{bad, bad, stats(5, 0, 0), bad, bad, bad}
	for i, w := range checks {
		if got, want := m.Check(w), i == len(checks)-1; got != want {
			t.Fatalf("check %d: abort=%v, want %v", i+1, got, want)
		}
	}
}

func TestP99UsesNearestRank(t *testing.T) {
	var s Stats
	for i := 1; i <= 150; i++ {
		s.Add(true, time.Duration(i)*time.Millisecond)
	}
	// 0.99 * 150 = 148.5, so the nearest rank is 149.
	if got := s.P99(); got != 149*time.Millisecond {
		t.Fatalf("p99 = %v", got)
	}
}
