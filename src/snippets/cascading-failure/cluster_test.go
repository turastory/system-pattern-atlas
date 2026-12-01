package cascade

import (
	"reflect"
	"sync"
	"testing"
	"time"
)

var config = HealthCheckConfig{
	Timeout:            500 * time.Millisecond,
	Interval:           500 * time.Millisecond,
	UnhealthyThreshold: 2,
	HealthyThreshold:   2,
}

func TestHealthCheckerNeedsFailuresInARow(t *testing.T) {
	c := NewHealthChecker(config)
	c.Record(600*time.Millisecond, true)
	c.Record(100*time.Millisecond, true)
	c.Record(0, false)
	if !c.Healthy() {
		t.Fatal("one failure after a pass must not mark the host unhealthy")
	}
	c.Record(501*time.Millisecond, true)
	if c.Healthy() {
		t.Fatal("two failures in a row must mark the host unhealthy")
	}
	c.Record(500*time.Millisecond, true)
	if c.Healthy() {
		t.Fatal("one pass must not bring it back")
	}
	c.Record(0, true)
	if !c.Healthy() {
		t.Fatal("two passes in a row must bring it back")
	}
}

func TestRoutableHostsPanicThreshold(t *testing.T) {
	cases := []struct {
		healthy   []bool
		threshold float64
		want      []int
	}{
		{[]bool{true, false, true, true}, 50, []int{0, 2, 3}},
		{[]bool{true, false, true, false}, 50, []int{0, 2}},
		{[]bool{true, false, false, false}, 50, []int{0, 1, 2, 3}},
		{[]bool{false, false, true, false}, 0, []int{2}},
		{[]bool{false, false}, 0, []int{}},
	}
	for _, c := range cases {
		if got := RoutableHosts(c.healthy, c.threshold); !reflect.DeepEqual(got, c.want) {
			t.Errorf("RoutableHosts(%v, %v) = %v, want %v", c.healthy, c.threshold, got, c.want)
		}
	}
}

func TestRequestLimitUnderConcurrency(t *testing.T) {
	limit := NewRequestLimit(10)
	var wg sync.WaitGroup
	var mu sync.Mutex
	acquired := 0
	for range 100 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if limit.TryAcquire() {
				mu.Lock()
				acquired++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if acquired != 10 {
		t.Fatalf("acquired %d slots, want 10", acquired)
	}
	limit.Release()
	if !limit.TryAcquire() {
		t.Fatal("a released slot must be available again")
	}
}
