package tightretry

import (
	"reflect"
	"testing"
)

func outage(startMs, endMs int) Config {
	c := Base
	c.OutageStartMs, c.OutageEndMs = startMs, endMs
	return c
}

func TestSameSeedSameRun(t *testing.T) {
	for _, p := range []Policy{RetryNow, RetryFixed, RetryJitter, RetryQuota} {
		if a, b := Run(Base, p), Run(Base, p); !reflect.DeepEqual(a, b) {
			t.Fatalf("%s differs between runs", p.Strategy)
		}
	}
}

func TestShortBlipIsHarmless(t *testing.T) {
	r := Run(outage(1_000, 1_050), RetryNow)
	if r.Succeeded != r.Requests || r.Wasted != 0 || r.RecoveredAtMs < 0 || r.RecoveredAtMs > 1_200 {
		t.Fatalf("blip: %+v", r)
	}
}

func TestRetryingRightAwayNeverRecovers(t *testing.T) {
	now, fixed, jitter := Run(Base, RetryNow), Run(Base, RetryFixed), Run(Base, RetryJitter)
	if now.RecoveredAtMs != -1 || fixed.RecoveredAtMs != -1 {
		t.Fatalf("recovered: now %d fixed %d", now.RecoveredAtMs, fixed.RecoveredAtMs)
	}
	if now.Wasted == 0 || now.GaveUp == 0 || now.PeakPerSec < 100*1_000 {
		t.Fatalf("now: %+v", now)
	}
	if !(now.Attempts > fixed.Attempts && fixed.Attempts > 10*jitter.Attempts) {
		t.Fatalf("attempts: %d %d %d", now.Attempts, fixed.Attempts, jitter.Attempts)
	}
	if jitter.RecoveredAtMs < Base.OutageEndMs || jitter.Succeeded != jitter.Requests || jitter.Wasted != 0 {
		t.Fatalf("jitter: %+v", jitter)
	}
}

func TestQuotaStopsRetriesInALongOutage(t *testing.T) {
	long := outage(1_000, 4_000)
	jitter, quota := Run(long, RetryJitter), Run(long, RetryQuota)
	if jitter.RecoveredAtMs != -1 {
		t.Fatalf("jitter recovered at %d", jitter.RecoveredAtMs)
	}
	if quota.RecoveredAtMs != long.OutageEndMs || quota.Refused == 0 || quota.Wasted != 0 {
		t.Fatalf("quota: %+v", quota)
	}
}

func TestWait(t *testing.T) {
	rng := NewRng(1)
	if Wait(RetryNow, 3, rng) != 0 || Wait(RetryFixed, 3, rng) != 100 {
		t.Fatal("immediate or fixed")
	}
	exp := Policy{Strategy: Exponential, BaseMs: 20, CapMs: 1_000}
	for retry, want := range map[int]float64{1: 20, 2: 40, 6: 640, 7: 1_000, 20: 1_000} {
		if got := Wait(exp, retry, rng); got != want {
			t.Fatalf("retry %d: %v", retry, got)
		}
	}
	for retry := 1; retry < 12; retry++ {
		if got := Wait(RetryJitter, retry, rng); got < 0 || got >= 1_000 {
			t.Fatalf("jitter retry %d: %v", retry, got)
		}
	}
}
