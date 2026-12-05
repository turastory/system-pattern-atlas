package drstrategies

import (
	"sync"
	"testing"
)

func TestRouterMovesAfterThresholdFailuresInARow(t *testing.T) {
	r := &Router{Primary: "region-a", Recovery: "region-b", FailureThreshold: 3}
	for i, ok := range []bool{false, false, true, false, false} {
		r.Check(ok)
		if r.Target() != "region-a" {
			t.Fatalf("check %d: moved too early", i)
		}
	}
	r.Check(false)
	if r.Target() != "region-b" || !r.FailedOver() {
		t.Fatal("did not move after three failures in a row")
	}
	r.Check(true)
	if r.Target() != "region-b" {
		t.Fatal("a healthy check must not fail back on its own")
	}
	r.FailBack()
	if r.Target() != "region-a" {
		t.Fatal("FailBack did not return to the primary")
	}
}

func TestRouterIsSafeForConcurrentUse(t *testing.T) {
	r := &Router{Primary: "a", Recovery: "b", FailureThreshold: 2}
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := 0; j < 100; j++ {
				r.Check(false)
				_ = r.Target()
			}
		}()
	}
	wg.Wait()
	if r.Target() != "b" {
		t.Fatal("expected failover")
	}
}
