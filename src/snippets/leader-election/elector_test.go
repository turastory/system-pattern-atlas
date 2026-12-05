package leaderelection

import (
	"testing"
	"time"
)

var t0 = time.Unix(0, 0)

func at(ms int) time.Time { return t0.Add(time.Duration(ms) * time.Millisecond) }

func mustNew(t *testing.T, id string, s Store) *Elector {
	t.Helper()
	e, err := New(id, s, KubeDefaults)
	if err != nil {
		t.Fatal(err)
	}
	return e
}

func TestOneCandidateTakesEmptySlot(t *testing.T) {
	s := &MemoryStore{}
	c1, c2 := mustNew(t, "c1", s), mustNew(t, "c2", s)
	if !c1.TryAcquireOrRenew(at(0)) || c2.TryAcquireOrRenew(at(0)) {
		t.Fatal("want c1 only")
	}
}

func TestHandoverAfterLeaseDurationSinceLastSeenChange(t *testing.T) {
	s := &MemoryStore{}
	c1, c2 := mustNew(t, "c1", s), mustNew(t, "c2", s)
	c1.TryAcquireOrRenew(at(0))
	c2.TryAcquireOrRenew(at(500))
	c1.TryAcquireOrRenew(at(2000)) // last renewal, then c1 crashes
	ms := 2500
	for ; !c2.TryAcquireOrRenew(at(ms)); ms += 2000 {
	}
	if ms < 2500+15000 || ms >= 2500+17000 {
		t.Fatalf("c2 took over at %d ms", ms)
	}
	if r, _, _ := s.Get(); r.Holder != "c2" || r.Transitions != 1 {
		t.Fatalf("record %+v", r)
	}
}

type cutStore struct {
	inner *MemoryStore
	cut   bool
}

func (c *cutStore) Get() (Record, int, bool) {
	if c.cut {
		return Record{}, 0, false
	}
	return c.inner.Get()
}
func (c *cutStore) Put(r Record, v int) bool { return !c.cut && c.inner.Put(r, v) }

func TestCutOffLeaderGivesUpBeforeReplacement(t *testing.T) {
	s := &MemoryStore{}
	cs := &cutStore{inner: s}
	c1, c2 := mustNew(t, "c1", cs), mustNew(t, "c2", s)
	c1.TryAcquireOrRenew(at(0))
	c2.TryAcquireOrRenew(at(100))
	cs.cut = true
	gaveUp := 2000
	for ; c1.TryAcquireOrRenew(at(gaveUp)); gaveUp += 2000 {
	}
	if gaveUp != 10000 {
		t.Fatalf("c1 gave up at %d ms", gaveUp)
	}
	taken := 100
	for ; !c2.TryAcquireOrRenew(at(taken)); taken += 2000 {
	}
	if taken <= gaveUp {
		t.Fatalf("c2 took over at %d ms, before c1 gave up at %d ms", taken, gaveUp)
	}
}

func TestReleaseHandsOverOnNextTry(t *testing.T) {
	s := &MemoryStore{}
	c1, c2 := mustNew(t, "c1", s), mustNew(t, "c2", s)
	c1.TryAcquireOrRenew(at(0))
	c2.TryAcquireOrRenew(at(1000))
	c1.Release(at(1500))
	if c1.IsLeader(at(1500)) || !c2.TryAcquireOrRenew(at(3500)) {
		t.Fatal("want c2 to lead after the release")
	}
}

func TestTimingCheck(t *testing.T) {
	if KubeDefaults.Check() != nil {
		t.Fatal("defaults rejected")
	}
	if (Timing{LeaseDuration: 10 * time.Second, RenewDeadline: 10 * time.Second, RetryPeriod: 2 * time.Second}).Check() == nil {
		t.Fatal("RenewDeadline == LeaseDuration accepted")
	}
}
