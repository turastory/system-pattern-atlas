package overload

import (
	"testing"
	"time"
)

func at(ms int) time.Time { return time.UnixMilli(int64(ms)) }

func d(ms int) time.Duration { return time.Duration(ms) * time.Millisecond }

// warm starts a Codel and feeds it one request: folly starts the first interval at construction,
// so the second request already closes it.
func warm(t *testing.T) *Codel {
	t.Helper()
	c, err := NewCodel(FollyCodelDefaults, at(0))
	if err != nil {
		t.Fatal(err)
	}
	c.ShouldDrop(0, at(1))
	return c
}

func TestCodelStaysQuietWhileTheQueueDrains(t *testing.T) {
	c := warm(t)
	for _, step := range []struct{ delay, now int }{{50, 2}, {3, 20}, {80, 60}, {80, 120}, {80, 130}} {
		if c.ShouldDrop(d(step.delay), at(step.now)) {
			t.Fatalf("dropped at %d ms although the last interval's minimum was under target", step.now)
		}
	}
}

func TestCodelDropsOldRequestsWhenOverloaded(t *testing.T) {
	c := warm(t)
	c.ShouldDrop(d(40), at(2))
	c.ShouldDrop(d(30), at(50))
	if c.ShouldDrop(d(30), at(120)) {
		t.Fatal("the first request of an interval must not be dropped")
	}
	if !c.ShouldDrop(d(11), at(130)) {
		t.Fatal("a request over 2 x target must be dropped while overloaded")
	}
	if c.ShouldDrop(d(10), at(140)) {
		t.Fatal("a request at 2 x target must be served")
	}
}

func TestCodelRejectsBadOptions(t *testing.T) {
	if _, err := NewCodel(CodelOptions{TargetDelay: d(100), Interval: d(100)}, at(0)); err == nil {
		t.Fatal("want an error when TargetDelay is not below Interval")
	}
}

func TestRetryBudget(t *testing.T) {
	b := EnvoyRetryBudgetDefaults
	for active, want := range map[int]int{100: 20, 104: 20, 5: 3} {
		if got := b.Limit(active); got != want {
			t.Errorf("Limit(%d) = %d, want %d", active, got, want)
		}
	}
	if !b.CanRetry(100, 19) || b.CanRetry(100, 20) {
		t.Error("CanRetry must allow 19 and refuse 20 retries in flight at 100 active requests")
	}
	if !b.CanRetry(0, 2) || b.CanRetry(0, 3) {
		t.Error("min_retry_concurrency must allow up to 3 retries in flight")
	}
}
