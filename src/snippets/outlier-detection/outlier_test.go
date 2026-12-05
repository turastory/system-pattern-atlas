package outlier

import (
	"testing"
	"time"
)

var t0 = time.Date(2026, 12, 6, 0, 0, 0, 0, time.UTC)

func fail(b *Balancer, addr string, n int, now time.Time) {
	for i := 0; i < n; i++ {
		b.Report(addr, true, now)
	}
}

func TestEjectsAfterConsecutiveFailures(t *testing.T) {
	b := New([]string{"a", "b", "c", "d", "e"}, Options{BaseEjection: 2 * time.Second, MaxEjectionPercent: 20})
	fail(b, "b", 4, t0)
	if b.Ejected("b", t0) {
		t.Fatal("ejected after 4 failures")
	}
	b.Report("b", true, t0)
	if !b.Ejected("b", t0) {
		t.Fatal("not ejected after 5 failures in a row")
	}
	for i := 0; i < 10; i++ {
		if addr, _ := b.Pick(t0); addr == "b" {
			t.Fatal("picked an ejected host")
		}
	}
}

func TestASuccessResetsTheCount(t *testing.T) {
	b := New([]string{"a", "b", "c", "d", "e"}, Options{MaxEjectionPercent: 20})
	for i := 0; i < 20; i++ {
		b.Report("b", i%3 != 0, t0)
	}
	if b.Ejected("b", t0) {
		t.Fatal("ejected a host that never failed 5 times in a row")
	}
}

func TestEachEjectionLastsLonger(t *testing.T) {
	b := New([]string{"a", "b", "c", "d", "e"}, Options{BaseEjection: 2 * time.Second, MaxEjection: 5 * time.Second, MaxEjectionPercent: 20})
	now := t0
	for i, want := range []time.Duration{2 * time.Second, 4 * time.Second, 5 * time.Second} {
		fail(b, "b", 5, now)
		if !b.Ejected("b", now.Add(want-time.Millisecond)) || b.Ejected("b", now.Add(want)) {
			t.Fatalf("ejection %d did not last %v", i+1, want)
		}
		now = now.Add(want)
	}
}

func TestDefaultCapEjectsNobodyInFiveHosts(t *testing.T) {
	b := New([]string{"a", "b", "c", "d", "e"}, Options{})
	fail(b, "b", 5, t0)
	if b.Ejected("b", t0) {
		t.Fatal("ejected with max_ejection_percent 10 and 5 hosts")
	}
}

func TestCapKeepsAllButOneWhenEveryHostFails(t *testing.T) {
	b := New([]string{"a", "b", "c", "d", "e"}, Options{MaxEjectionPercent: 20})
	for _, addr := range []string{"a", "b", "c", "d", "e"} {
		fail(b, addr, 5, t0)
	}
	if got := b.ejectedAt(t0); got != 1 {
		t.Fatalf("ejected %d hosts, want 1", got)
	}
	if _, err := b.Pick(t0); err != nil {
		t.Fatal(err)
	}
}
